# Task — the document read carries the document's run once

Follows: `2026-12-07-one-bar-for-the-run.task.md` (the bar this task feeds).

## Task restatement

The run bar in the document Translations panel rebuilds "the run" from the per-locale copies of
`run` in the document read. `barState.ts` takes the live run from the first live locale, and for
a failed bar takes the Retry list from the first ended locale and the failed locale and message
from the first failed locale, in read order. With two ended runs on one document — possible,
because a failed run does not block a new start — the bar mixes the two runs, and neither need be
the run Retry acts on: `POST /run/:collection_slug/:collection_id` repeats the document's newest
run (`server/features/run-translation/handler.ts`, rows sorted by `-queuedAt`). The server also
names the failed locale as the first locale to fail by time, the client by read order.

The document read gains one `run`: the document's newest run, chosen by the same function `/run`
uses, or `null`. The bar, the run draft key and the live check read that field instead of walking
the locales. The per-locale `run` stays, because rows still show their own status.

## What already exists

- Platform / installed: nothing applies — this is a choice over the plugin's own run records.
- Project: `server/modules/runs/runStateOf.ts` already answers a locale's run (siblings by handle,
  project order, `firstToFail`, client-safe message). `assignmentsFromRows` + store order is how
  `/run` picks its run today. `readState` (`server/features/_lib/stateReads.ts`) applies the
  failure window to the rows the read shows.
- Verdict: extend `runStateOf.ts` with the document-level answer (it reuses the file's private
  `inProjectOrder`, `firstToFail`, `failureOf`); extract the "newest run" choice into one function
  in the runs module that `/run` and the read both call.

## Decisions

1. **The wire shape is its own type, `DocumentRunState`, in `types/wire/DocumentRunState.ts`.**
   A union by status — `queued`, `running` (with `current`, the locale being translated) and
   `failed` (with `failedLocale` and `message`) — each with `locales` (project order), `queuedAt`
   and `undelivered`. Lost: reusing the per-locale `RunState` — it has `not-started`, a per-locale
   word that means nothing for a whole run, and it lacks `undelivered`/`current`, so the client
   would still have to walk the locales. Lost: an optional `current`/`failedLocale` on one flat
   object — admits states the server never produces.
2. **One function decides which run is the document's newest: `newestRun(rows)` in
   `server/modules/runs/newestRun.ts`, returning that run's rows.** `/run` takes its assignment
   from it; the read takes the handle from it. The choice is the latest `queuedAt`, the first row
   winning a tie, which is what store order plus `assignmentsFromRows` gave `/run` before. Lost:
   reading the newest run from the rows `readState` already returns — that read omits cancelled
   rows and failures outside the window, so after a cancel it would pick an older failed run that
   `/run` would not repeat.
3. **The read finds the newest run among all the document's rows (`findByDocument`, the query
   `/run` makes), and answers its state from all of that run's rows; the rows `readState` shows
   decide only whether it is shown.** A newest run none of whose rows the windowed read shows —
   delivered, cancelled, or failed before the failure window — answers `null`, the same window the
   per-locale rows obey, so the bar never shows a failure the rows have stopped showing. Lost:
   answering the state from the windowed rows alone — that read leaves out a live run's delivered
   locales (it fetches deliveries only next to a failure), so `locales` would shrink and the
   bar's "k of N" would stay at 1 (found in review). Lost: a second copy of the window rule over
   the `findByDocument` rows. Cost: one more run-record query per document read, run in parallel
   with the existing reads.
4. **The status of a whole run:** any row running → `running`; else any row pending → `queued`;
   else any row not delivered → `failed`; all delivered → `null`. `undelivered` is the run's
   locales whose row did not deliver. `failedLocale` is `firstToFail` (earliest settled failed
   row); a run with only abandoned rows names its first undelivered locale in project order, and
   the message is that row's client-safe error, as the per-locale state does.
5. **The client reads `read.data.run` in one place per question.** `barState.ts` maps the
   document run to the bar (deleting `runOf`, `isLive`, `hasEnded` and the read-order walk);
   `runKeyOf` takes the document run. "Queued or running" becomes one exported predicate,
   `isLiveRun`, in `documentPanelStatus.ts`, used by `hasLiveRun` and `runKeyOf`. `hasLiveRun`
   keeps reading per-locale runs, because the list read (`collectionBatch`, list polling) carries
   no document run. `idleStateOf` and `runPlan.ts` are not changed: the next task rewrites them.
6. **The failed bar's `message` becomes `string`, not `string | null`.** The read always carries a
   message for a failed run, so the `null` branch in `failedLine` had no producer. Lost: keeping
   `null` — a state the system never produces.
7. **README: no change.** The document-state route is not in the README's public route table
   ("Routes not listed here serve the admin and may change in any release"), and the panel's
   visible behaviour is already described there; the fix makes it true in one more case.

Placement: wire type in `src/types/wire/`; `newestRun.ts` and the document answer in
`server/modules/runs/` (exported from its barrel for the two features); read wiring in
`server/features/get-document-state/handler.ts`; client changes in
`client/entities/translation/model/` and `client/widgets/translate-document/ui/useRunDraft.ts`.

New surface: `DocumentRunState` (wire, two readers: the bar and the draft key), `newestRun` (two
callers: `/run` and the read), `documentRunStateOf` (one caller, the read; it sits beside
`runStateOf` to share its private helpers), `isLiveRun` (callers `hasLiveRun`, `runKeyOf`).
Shape check fired on: a field added to a published type (`DocumentTranslationState.run`) — compared
in decision 1; two predicates over one input (`isLive`/`hasEnded`) — both deleted.

Written contract: `newestRun` owes "the same run `/run` repeats"; pinned by a handler test that runs
both handlers over the same rows.

## Acceptance criteria

| AC | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC1 | With two ended runs in the read, the bar shows the newest run only: its failed locale, its message, its Retry list | `bunx vitest run src/client/entities/translation/model/__tests__/barState.test.ts -t "newest run"` | exit 0, the case runs |
| AC2 | The bar's failed locale is the read run's `failedLocale` (the server's first to fail), not the first failed locale in read order | same file, `-t "first to fail"` | exit 0, the case runs |
| AC3 | The server answers a document run: running with its current locale, queued, failed with the first locale to fail by time and its message, the abandoned-only fallback, `null` when all delivered or no rows | `bunx vitest run src/server/modules/runs/__tests__/documentRunStateOf.test.ts` | exit 0 |
| AC4 | The read's `run` is the run `/run` repeats: same rows through both handlers give the same run; a newer cancelled run hides an older failure; a newer delivered run answers `null`; a live run counts a locale it already delivered | `bunx vitest run src/server/features/get-document-state/__tests__/handler.test.ts -t "the document's run"` | exit 0, cases run |
| AC5 | `/run` still picks the newest run, now through `newestRun` | `bunx vitest run src/server/modules/runs/__tests__/newestRun.test.ts src/server/features/run-translation` | exit 0 |
| AC6 | "Queued or running" is written once in the client model | `grep -rnE 'status === "queued" \|\| .*status === "running"' src/client \| grep -v __tests__ \| wc -l` | `1` |
| AC7 | The stub world's document read carries `run`, and its scenarios pass | `bunx vitest run src/client/entities/translation/__tests__/stub-world` | exit 0 |
| AC8 | On the built plugin with the fake provider, a document with two failed runs reads the newest as its `run` | `cd apps/dev && bunx vitest run -c vitest.integration.config.ts src/integration/translator/the-document-shows-its-newest-run.int.test.ts` after the plugin build | exit 0 |
| AC9 | Package tests, type-check, lint (no new findings) and the plugin build pass | `bun run test`, `bun run check-types`, `bun run lint` in the package; `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` | exit 0; no lint finding in a changed file that was not there before |

## Pre-flight

- AC1–AC5, AC7 (new cases), AC8: the named cases and files do not exist yet — change; each is
  written red first.
- AC6: `grep … | wc -l` → `3` (barState.ts, documentPanelStatus.ts, runDraft.ts) — change, fails now.
- AC9: `bunx vitest run` → 325 files passed, 1 skipped; `bun run check-types` → exit 0 — invariant,
  passes now. Lint and build baselines are taken before the first edit.

## Risk notes

- High risk: the change adds a field to a published wire type read by the panel, and changes which
  rows `/run` picks from (behaviour meant to stay identical). Both handlers are pinned by tests
  over the same rows.
- The per-locale `run.locales` still lists only the rows the windowed read shows, so during a live
  run a row's own copy can omit an already delivered locale; the document run does not. Rows do not
  show progress, so nothing reads that difference.
- `newestRun` picks the latest `queuedAt` itself rather than trusting store order; the store
  already sorts by `-queuedAt`, so the choice is the same either way.
- One extra run-record query per document read.

## Open questions

- [non-blocking] Should the document panel's polling and `runPlan`'s `live` read the document run
  too? Recommended: not in this task — `runPlan.ts` is rewritten by the next task, and polling is
  shared with the list read, which has no document run; both already agree with the document run
  because a live run blocks every new start.

## Decisions by the owner

- 2026-12-07 — approved by the owner: the read carries the document's newest run (the one `/run`
  acts on) as an additive field; the server computes it where the document state is read, with
  one shared choice of "newest run"; the bar, the draft key and the live check read it; the
  per-locale `run` stays; the README gets the field only if the document-state response is
  documented.
