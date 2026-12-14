Build step: 2026-12-14-provider-failures-say-what-happened.design.md #1

# Provider failures say what happened - step 1 contract: the catalogue

Date: 2026-12-14. Decisions D1-D8 of `2026-12-14-provider-failures-say-what-happened.design.md` and the owner's decisions in the definition are adopted and not reopened here.

## Requirements / Task restatement

Build step 1 of the design: the catalogue of editor texts. Six new internal failure reasons are added (`rate-limited`, `key-rejected`, `service-error`, `service-timed-out`, `schema-rejected`, `model-no-structured-output`), every editor text is rewritten for a non-technical reader, the generic fallback text is replaced, and a function `reasonText(reason | null)` answers a text for a reason or the fallback for none. A test over the whole catalogue refuses the words an editor must never read.

Nothing yet produces the six new reasons: classification at the provider edge is step 2, and storing and reading the reason is step 3. The reasons exist and have text, and no failure reaches them until those steps land. Nothing is added to `src/index.ts`, `TranslationFailureCode` is untouched (D2), and no stored data changes.

## What already exists

- Platform: nothing relevant.
- Installed libraries: nothing needed.
- Project: `core/errors/failureReason.ts` holds `REASONS`, `markFailureReason` and `readFailureReason`; `server/shared/http/toClientErrorMessage.ts` holds the total `REASON_TEXT: Record<UserFacingFailureReason, string>`, `failureReasonText(message)` and `GENERIC_TRANSLATION_ERROR`. `failureReason.test.ts` already round-trips every entry of `REASONS`, so each new reason is covered by it for free. `withErrorHandler.ts` calls `failureReasonText` and `toClientErrorMessage`. The tests of `toClientErrorMessage` and `withErrorHandler` use `vi.stubEnv("NODE_ENV", ...)` and `markFailureReason`, which is all a test needs to express a marked message, an unmarked one, and each environment.
- Verdict: no new abstraction beyond `reasonText`, which the design names, with `failureReasonText` as its caller now and `runStateOf` and `runToStatusItem` in step 3.

## Decisions

1. **The six reasons are appended to `REASONS`; no new public failure code.** The total `Record` in `toClientErrorMessage.ts` then forces a text for each at type-check. Lost: new `TranslationFailureCode` values (D2: a host that switches on `transport` would silently stop matching). Cites: `TranslationFailureCode` is public (`provider/index.ts:9`).
2. **`reasonText(reason: UserFacingFailureReason | null): string` lives in `toClientErrorMessage.ts`, beside the catalogue; `null` answers the fallback.** `failureReasonText(message)` becomes `readFailureReason` followed by `reasonText`, so the function has a real caller from this step on. Lost: returning `string | null` and letting each reader pick the fallback (two readers in step 3 would repeat the choice); a separate file (the catalogue is the one place that owns the copy). Cites: D7, `REASON_TEXT` is not exported and has to stay the only place that holds texts.
3. **The fallback stays its own constant, `GENERIC_TRANSLATION_ERROR`, with the new wording; the constant keeps its name.** It is not a reason (D8). Lost: renaming it (churn in `withErrorHandler` and three test files for no gain); making it a reason (it would then be storable). Cites: the constant is imported by `toClientErrorMessage.test.ts`, `withErrorHandler.test.ts` and `http/index.ts`.
4. **The wording is proposed below and judged by criteria, not by exact strings, except where the definition fixes the content (R1: the rate-limit text says to wait and try again).** Texts that already read well for a non-technical reader (`service-no-answer`, `service-unreachable`, `translation-damaged`, `translation-incomplete`) are kept as they are. Lost: pinning every string in tests (a copy edit would then break a test that guards nothing). Cites: R5 asks for properties of the text.
5. **The banned words are one test over the whole catalogue**, iterating `REASONS` and the fallback, so a reason added later is covered without touching it. Banned: "server log(s)", "config", "setting(s)", a backtick, and "access rule(s)/function(s)". Cites: R5, design D8.
6. **No barrel change.** `reasonText` is not added to `server/shared/http/index.ts` yet: the barrel rule lists a name only for a named consumer, and the consumers (`runStateOf`, `runToStatusItem`) arrive in step 3, which adds the line.
7. **Test doubles.** Every case in the criteria is expressible with what exists: `markFailureReason(reason, detail)` for a marked message, a plain string for an unmarked one, `reasonText(null)` for a row that kept no reason (the rolled-back row of the seam trace), `vi.stubEnv("NODE_ENV", ...)` for production and development, `REASONS` for iteration. No new helper or stub is needed in this step.

Proposed wording (public behaviour; the owner reviews it at the gate):

| Reason | Text |
|---|---|
| `rate-limited` | The translation service is receiving too many requests right now. Wait a few minutes and try again. |
| `key-rejected` | The translation service did not accept the sign-in details it was given. Ask a developer to check them. |
| `service-error` | The translation service had a problem on its side. Try again in a few minutes. |
| `service-timed-out` | The translation service took too long to answer. Try again in a moment. |
| `schema-rejected` | The translation service could not handle the structure of this document. Ask a developer to look into it. |
| `model-no-structured-output` | The chosen translation model cannot answer in the form the plugin needs. Ask a developer to choose another model. |
| `model-unavailable` | The translation model this project is set to use is not available. Ask a developer to choose a model that can be used. |
| `translation-not-configured` | Translation is not set up yet. Ask a developer to finish the setup. |
| `permission-denied` | This translation was not saved because the person who requested it is not allowed to edit the target document. Ask an administrator to check their permissions. |
| `source-unreadable` | This translation did not run because the person who requested it is not allowed to read the source document. Ask an administrator to check their permissions. |
| `requester-missing` | This translation was not saved because the person who requested it no longer has an account. Ask an administrator to start it again. |
| `permission-check-failed` | This translation was not saved because the permissions of the target document could not be checked. If a save started it, that save was undone. Ask a developer to look into it. |
| fallback | The translation did not finish because of an unexpected problem. Try again in a moment, and if it keeps failing, ask a developer to look into it. |

The four kept texts: `service-no-answer`, `service-unreachable`, `translation-damaged`, `translation-incomplete`.

New surface: `reasonText` (callers: `failureReasonText` now, `runStateOf` and `runToStatusItem` in step 3) and six union members of an internal type; nothing exported from `src/index.ts`. Shape-check triggers: none fired (no field on a published type, no optional parameter, no exported signature; `reasonText` takes one value). Written contract of a unit: `reasonText`, specified in the criteria; tests are written from the criteria, red first, with `reasonText` stubbed to return an empty string and the reasons and texts as they are now. Escalate: no, the design is adopted.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R5 | `REASONS` holds the ten current reasons and the six new ones, exactly sixteen, with no duplicate | unit test in `src/core/errors/__tests__/failureReason.test.ts`, `-t "names every reason"` | exit 0, the case runs |
| AC2 | R5 | Every reason in `REASONS` has an editor text: `reasonText(reason)` is a non-empty string, and no two reasons share a text | unit test in `src/server/shared/http/__tests__/reasonText.test.ts` iterating `REASONS` | exit 0, one case per reason plus the distinctness case |
| AC3 | R5 | No editor text of any reason, and not the fallback, matches a banned pattern: "server log(s)", "config", "setting(s)", a backtick, "access rule(s)", "access function(s)" (case-insensitive) | the same file, one case per reason and one for the fallback | exit 0 |
| AC4 | R5 | Every editor text, the fallback included, tells the reader what to do: it contains "try again" or "ask" (case-insensitive) | the same file | exit 0 |
| AC5 | R5 | The rate-limit text (R1's wording) contains "wait" and "try again"; the texts of `key-rejected`, `schema-rejected`, `model-no-structured-output`, `model-unavailable` and `translation-not-configured` contain "developer" | the same file | exit 0 |
| AC6 | R5 | `reasonText(null)` is the fallback and differs from every reason's text (the row that kept no reason, as after a rollback in the seam trace) | the same file | exit 0 |
| AC7 | R5 | The fallback no longer says "server logs": `GENERIC_TRANSLATION_ERROR` matches no banned pattern; outside development `toClientErrorMessage` of an unmarked message returns it, and in development an unmarked message still passes through raw | `src/server/shared/http/__tests__/toClientErrorMessage.test.ts` with `vi.stubEnv("NODE_ENV", "production")` and `"development"` | exit 0 |
| AC8 | R5 | For every reason, a marked message whose detail holds a vendor-looking string (`sk-proj-abc123`, a model name) renders `reasonText(reason)` in production, development and with `NODE_ENV` unset, and the detail and the `[translator:` marker never appear | `toClientErrorMessage.test.ts`, one loop over `REASONS` and the three environments | exit 0 |
| AC9 | R5 | `REASON_TEXT` stays a total `Record<UserFacingFailureReason, string>`: with one entry removed, type-check fails with an error naming `toClientErrorMessage.ts` | remove the `translation-not-configured` entry, run `bun run check-types` in the package, see the error, restore the entry | an error naming `toClientErrorMessage.ts` while removed; none after restoring |
| AC10 | - | No public surface changed: `src/index.ts` has no diff, and `TranslationFailureCode` is still the five current literals | `git diff --stat -- packages/payload-plugin-translator/src/index.ts` is empty; `grep -n "REASONS\|reasonText" src/index.ts` finds nothing | no diff, no hit |
| AC11 | - | The tests that pinned the old texts are updated, and the package suite stays green, the file-size ceiling test included | `bunx vitest run` in `packages/payload-plugin-translator` | exit 0 |
| AC12 | - | No new type error and no lint finding in a changed file | `bun run check-types` in the package, and `bunx ultracite check <changed files>` from the repo root | no finding naming a changed file |

The seam trace walked four scenarios; the ones that reach this step are covered: R1 (the text of `key-rejected` and its next step, AC2-AC5), R2 (a row with no stored reason reads the fallback, AC6), R3 (the two advice reasons have their own text, AC2, AC5). R4 (who states "last attempt") belongs to the attempt log, see Risk notes.

## Pre-flight

Commands run against the untouched tree, with a scratch script (removed after the run) that read `REASONS`, the text each reason renders through `toClientErrorMessage(markFailureReason(reason, "x"))`, and the fallback.

- AC1: the script prints 10 reasons - FAIL now (need 16) - change.
- AC2: not runnable before `reasonText` exists; the sixteen-reason loop cannot pass while six reasons are missing - change (fails now by absence).
- AC3: the script counts banned-pattern hits: `source-unreadable` 1, `model-unavailable` 2, `permission-denied` 1, `permission-check-failed` 3, `translation-not-configured` 1, the fallback 1 - FAIL now - change.
- AC4: the script finds no "try again" or "ask" in `source-unreadable`, `model-unavailable`, `permission-denied`, `requester-missing`, `permission-check-failed`, `translation-not-configured` and the fallback - FAIL now - change.
- AC5: the rate-limit reason does not exist; five of the six "developer" texts say nothing of a developer - FAIL now - change.
- AC6: `reasonText` does not exist - FAIL now - change.
- AC7: the fallback holds "server logs" - FAIL now; the development and production behaviour of `toClientErrorMessage` holds now (existing tests, 271 tests green across the touched folders) - change plus invariant.
- AC8: the existing test covers one reason only; the loop over sixteen cannot pass now - change. The behaviour for the ten current reasons holds now - invariant.
- AC9: with the `translation-not-configured` entry removed, check-types reported `toClientErrorMessage.ts(5,7): error TS2741: Property '"translation-not-configured"' is missing`; restored, the file has no diff - PASS now - invariant.
- AC10: `src/index.ts` has no diff and no hit for `REASONS` or `reasonText` - PASS now - invariant.
- AC11: `bunx vitest run` over `src/server/shared/http`, `src/core/errors`, `src/server/modules/runs`, `src/core/translation-pipeline/stages/translation`, `src/translation-providers/openai` and the file-size ceiling test - 23 files, 271 tests pass - invariant. The whole-package suite was not run here and is left to verification.
- AC12: `bun run check-types` in the package already fails on the untouched tree in two files this step does not touch (`src/core/domain/selection/TranslationFilter.ts(23,5)` and `src/server/features/enqueue-translation/model.ts(22,20)`, both TS2353 on a zod option `error`). The criterion therefore reads "no error naming a changed file", which holds now. `bunx ultracite check` does not run at all on the untouched tree: "Failed to build configuration. Rule 'bad-match-all-arg' not found in plugin 'oxc'". The lint half is `not-verified` until the linter runs; see Open questions.

## Risk notes

- Risk: low. Internal reasons and one copy catalogue, no stored data, no wire shape, no schema. The behaviour that changes for a person is the wording of failure texts; it is public and the owner reviews it (proposed table above).
- Size: normal, because a unit owes callers a written contract (`reasonText`) and the text is public behaviour. Every criterion is a unit test or the type-check; no running app is needed, because nothing in this step reaches a screen until steps 2 and 3.
- Wording of a reason that is not yet produced cannot be seen by an editor until steps 2 and 3 land. If the build stops after this step, an editor sees only the changed texts of the ten current reasons and the new fallback.
- Carried from the seam trace (finding 1, round 2), accepted by the owner on 2026-12-14 as a risk to carry: on the Payload runner, the one attempt that a futile stop ends is logged with `lastAttempt: false`, because the runner computes the flag before the call and the retry verdict is applied after it. It belongs to build step 5 (the attempt log, with the Payload runner's `lastAttempt`) and to build step 9 (the stop); step 1 builds neither. It must become a criterion of step 5's contract: for each reason a retry cannot fix on the Payload runner, the log line either says it is final or states, in a separate field, that no retry follows, and a test pins that a developer reading only that line is not told more attempts follow. Options named by the trace: document `lastAttempt` as "the queue limit was reached", let the runner state finality after the catch, or give the handler the runner's policy; the choice reopens D6 and is not made here.
- A reader that does a substring match on the old fallback ("See the server logs") would stop matching; a search of `src`, `apps` and the docs outside `docs/plans` found no such reader.

## Open questions

1. **Wording of the catalogue** *[non-blocking]* - the table above is a proposal. Recommended: approve it as written; the criteria hold for any wording that keeps the properties, so a later copy edit costs only the test cases that name a word ("wait", "developer").
2. **Lint cannot run on the untouched tree** *[non-blocking]* - `bunx ultracite check` fails on a missing rule in the oxc plugin, before any file is read. Recommended: build and verify with the type-check and the tests, record the lint half of AC12 as `not-verified`, and have the owner fix the linter setup separately; this step does not touch it.
3. **Type-check already fails on two files** *[non-blocking]* - `TranslationFilter.ts` and `enqueue-translation/model.ts` report a zod option `error`. Recommended: leave them, judge AC12 by "no error naming a changed file".
4. **README** *[non-blocking]* - the README does not quote the editor texts, so step 1 needs no README change; the proposed README and UPGRADING text of steps 3 and 10 are the owner's to cut. Recommended: nothing here.

## Decisions by the owner

- 2026-12-14 - decided by the owner: the seam-trace finding on `lastAttempt` (the Payload runner logs the one attempt a futile stop ends as not last) is carried as a risk and a criterion of the build step that owns the attempt log, not fixed in step 1.
- 2026-12-14 — approved by the owner: build as written.
