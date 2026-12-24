# Auto-translate asks the saver's rights again

## Goal

Restore the access check that auto-translate had in 1.x and lost in 2.0.0: a save queues a translation only when the user who saved may translate, the run acts with that user's rights, and it publishes only when that user may publish.

## Background

**1.0.1** (`git show @focus-reactive/payload-plugin-translator@1.0.1:packages/payload-plugin-translator/README.md`, lines 330-339):

- Auto-translate acts as the admin-panel user who saved the source, with that user's rights (since 0.20.0).
- A save by a user without `translate`, by a user of another auth collection, or with no user at all (a seed, a script, a Local API call without `user`) queues nothing.
- The job records who saved; when it runs it checks that user's current capabilities and document rights again, and writes nothing if the user is gone or lost them.
- The translation is published only when the saver holds `publish`; otherwise it stays a draft.

**2.0.0** (`docs/UPGRADING.md` lines 253-259 on `main`):

- Any save that changes the default locale's translatable content queues a run, whoever saved it.
- A save with no user queues a run that writes without access checks.
- A run queued by a publish publishes what it writes.

No decision record explains the change. The likely cause: in 1.x the check arrived with the shared guard plugin (0.20.0); `major/translator` rolled the guard back in favour of the translator's own access layer, and the auto-translate check was not carried over. Confirm this from history before building (`git log -S` over `src/server/modules/auto-translate/` on both lines), and say in the PR what was found.

## Why it matters

- A seed or script that saves 100 documents now queues 100 paid provider calls.
- Those runs write with Payload's access checks off.
- A publish by any user publishes the translations, whatever that user's `publish` right says.

## Scope

1. A save queues a run only when the saver passes the `translate` right (`translatorPlugin({ access: { translate } })`), asked with the saver's `req` and the channel it came through.
2. A save with no user queues nothing, as in 1.x. Decide and record whether a host can opt back in (for example an explicit option on `withAutoTranslate`); default is off.
3. The run reads and writes as the saver, with Payload's access control on, like a run started from the admin.
4. A run queued by a publish publishes only when the saver passes the `publish` right of `documentTranslation({ access })`; otherwise it writes a draft. Decide what applies when `documentTranslation` is not configured, and record it.
5. When the job runs, the saver's rights are asked again; a user who is gone or lost the right gets nothing written. Check whether the run record (`translator-runs`) already carries the requester and reuse it.
6. Globals: the same rules for `AutoTranslateGlobal.hook.ts`.
7. A refused save must not fail or roll back the editor's save (the hook runs inside the save transaction); log once and skip, as the existing "actor we cannot name" case does (`docs/DEPRECATIONS.md`, "An actor we cannot name stops being read as no actor").

## Where to look

- `src/server/modules/auto-translate/` on `main`: `AutoTranslateEnqueue.hook.ts`, `AutoTranslateGlobal.hook.ts`, `enqueueAfterSave.ts`, `AutoTranslate.policy.ts`, `AutoTranslate.refusals.ts` and their tests.
- The same directory at the 1.0.1 tag, for the previous behaviour and its tests.
- How the enqueue routes ask rights today, to reuse rather than duplicate.

## Done when

- Tests, written against this contract before the code, cover: a saver with and without `translate`; no user; a user of another auth collection; a publish by a saver with and without `publish`; a saver who loses the right before the job runs; a global.
- `apps/dev`: saving as a user without `translate` queues nothing; running the seed queues nothing; a publish by an editor without `publish` leaves the translation as a draft.
- `README.md`, `docs/UPGRADING.md` (lines 253-259) and `docs/DEPRECATIONS.md` describe the new behaviour.
- Commit type `fix(translator)`, so it releases as a patch on 2.0.x. If the opt-in for no-user saves is added, it is `feat`.

## Open questions for the owner

- Should saves with no user (seeds, scripts) be able to opt in to auto-translate, and how?
- Which right decides publishing when `documentTranslation` is not in `modules`?
