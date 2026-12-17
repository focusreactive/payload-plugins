Requirements: 2026-12-17-bulk-list-keeps-states.md

# The bulk panel keeps its document list after Translate and shows each row's run state

All paths below are under `packages/payload-plugin-translator/src/client/` unless they start with `scenarios/`.

## Requirements / Task restatement

After Translate or Rebuild the panel stops removing the queued documents from the selection and stops closing itself when everything was queued. Each row then shows its own run state: Queued and Translating as today, and a new Failed state for a document whose last run failed or did not start, with one hint line per failed locale. The list read already refetches right after a send and polls while a run is live, so the rows move on their own. The scenario `editor-translates-in-bulk.md` is rewritten to match.

## What already exists — platform · installed · project · verdict

- Platform: nothing covers a tooltip with several lines; CSS `white-space: pre-line` breaks a string on `\n`.
- Installed: Radix Tooltip (already behind `Hint`) opens on hover and on focus; TanStack Query refetch and `refetchInterval` already drive the list read.
- Project: `RunMark` draws `failed`; `listChipOf` in `entities/translation/model/listChip.ts` already turns a failed run into `{ kind: "failed", message }` and a not-started run into the message "Not started: X failed first"; `liveKindsOf`, `batchOf`, `hasLiveRun`, `useRefreshTranslation` (refetch after a send), `pollWhileRunning` (polling), `queuedDocuments` (queued versus not queued, from the server answer).
- Verdict: reuse all of it. The only new code is one pure function that lists the failed locales per document, a wider row note, a `Failed` row label with a `Hint`, one CSS line on the bubble, and removals.

## Decisions

1. **Remove the removal.** `useQueueSelection` drops `leave` and `onAllQueued`; `useCollectionRunBar` drops `onDone`; `CollectionPanel` and `BulkPanelHost` drop the `onDone` prop and its `close` wiring. Lost: keeping `leave` behind a flag (no caller wants it, it is the behaviour being reversed). Cites: R2, R13 and the owner's decision of 2026-12-17.
2. **Failed detail comes from a new pure function, not from widening the live map.** `failedLinesOf(state: ListTranslationState): ReadonlyMap<DocumentId, readonly string[]>` in `entities/translation/model/collectionBatch.ts`, next to `liveKindsOf`. A document is in it only when no locale has a live run and at least one locale chip is `failed`; each line is `"<locale> — <message>"`, built from `listChipOf` so the not-started wording is the chips' own. Lost: putting `failed` into `liveKindsOf`'s map — its keys feed `batchOf`, so a failed document would be skipped and R6 (retry) would break. Cites: `useCollectionBatch.ts` line 50 (`new Set(live.keys())`).
3. **Live wins over failed.** A document with one locale failed and another live shows Queued or Translating; the failed line appears when the live runs end. Lost: two marks on one row. Cites: question 2, and that the batch treats the document as live.
4. **The row note becomes a small union with a field per state, not optional fields.** `DocumentRowNote` becomes `"unavailable" | { state: LiveKind; sentByPanel: boolean } | { state: "failed"; lines: readonly string[] }` (final names are the builder's; the shape is the decision). Lost: keeping the string note and adding optional `skipped?` and `failedLines?` — optional fields that are only meaningful with one state. Cites: `DocumentRows.types.ts`.
5. **"Skipped" versus "just queued" (R8) comes from the panel's own send.** `useQueueSelection` keeps the ids the last answer queued (`queuedDocuments(...).queued`, which stays in use; it was only the input of `leave`), `useCollectionRunBar` returns them, `CollectionPanel` passes them to `SelectedDocuments`, `documentRows` sets `sentByPanel`. A live row that is not in that set keeps "— skipped, already <state>"; one that is gets "— <state>". Lost: dropping the word "skipped" altogether (R8 asks for the two cases, and a document live before the send really is skipped). Cites: `DocumentRow.tsx` hidden text.
6. **Failed lines reach keyboard and screen-reader users twice.** The `Failed` label is wrapped in `Hint` (opens on focus as well as hover), and the same lines are in the row's visually hidden text. Lines are joined with `\n` into the `Hint`'s existing single `text` string, and the shared bubble gets `white-space: pre-line`. Lost: changing `Hint` to take a node or a list (a second API for one caller; the string stays the one contract). Cites: `shared/ui/Hint/Hint.tsx` takes `text: string`; `Bubble/styles.module.scss` has `max-width: 280px` and no break rule. Question 3 is answered this way; a long message wraps inside the 280 px (question 4), no truncation.
7. **Row order, polling interval and the server stay as they are** (questions 5 and R11). Cites: `polling.ts`, the wire types.
8. **Correction to R9.** The panel title counts `batch.queue + batch.skipped` today (`CollectionPanel.tsx`, `kept`), so it already counts every kept document and keeps doing so; the restore label "Show · N selected" counts the selection. Only "Translate · N", the gate and the bar line count documents still to queue, and they fall by themselves as queued documents turn live. No code change for this beyond the removal; AC9 asserts it.
9. **Zero option for every other clause of the definition:** R3, R6, R7 and R10 need no new code (`batchOf`, `liveKindsOf`, `useRefreshTranslation`, `pollWhileRunning`, the notice functions already behave so); they are covered by criteria that confirm it.

New surface: `failedLinesOf` (one caller in this task, `useCollectionBatch`; it is a pure function in a file that already holds its sibling, not a new abstraction layer). Shape check: the row note is the only published-shape change and is answered by decision 4. Written contract: none. Escalate: no.

## Acceptance Criteria

Test files: `widgets/bulk-translation-dashboard/ui/__tests__/bulkPanel.bar.test.tsx` (panel tests), `.../bulkPanel.runs.test.tsx`, `widgets/bulk-translation-dashboard/model/__tests__/documentRows.test.ts`, `entities/translation/model/__tests__/` for `failedLinesOf`. Run from `packages/payload-plugin-translator` with `bunx vitest run <file> -t "<name>"`.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R2 | Given three selected documents and a send that queues all of them, when the answer arrives, then the selection still holds the three ids and the panel lists three rows. | panel test in `bulkPanel.bar.test.tsx`, selection read from the fake repository, rows counted in the dialog | exit 0, the case runs |
| AC2 | R2 | Given a send with one refused and one busy document, then every document stays selected and the line "2 pages not queued — already translating, or refused. They stay selected." shows. | the rewritten first test of the block "what happens to the selection after Translate" | exit 0, the case runs |
| AC3 | R1, R7 | Given a document the send queued whose next read answers a queued run, then its row shows "Queued" with the ring; after the fake read answers running, "Translating" with the pulsing dot; after it answers a failed run, "Failed" with the red dot, with no reload. | panel test with a fake repository whose list read changes between answers, fake timers advanced past `POLL_INTERVAL_MS` | exit 0, the case runs |
| AC4 | R4, R5 | Given a document with locale de failed (message "Provider said no") and fr not started (failedLocale de), then `failedLinesOf` gives `["de — Provider said no", "fr — Not started: de failed first"]`, the row shows "Failed", and the `Hint` text (opened on focus) and the row's hidden text carry both lines. | model test for `failedLinesOf` and `documentRows`, plus a `DocumentRow` component test | exit 0, the cases run |
| AC5 | R6 | Given a selected document whose last run failed and one that is queued, when Translate is pressed, then the `enqueue` body carries the failed document only, and the bar count counted it. | panel test on the `enqueue` call body | exit 0, the case runs |
| AC6 | R3 | Given a kept list in which every document is live, then the Translate count is 0, Translate is blocked with a reason, and no request is sent. | panel test (gate), `enqueue` not called | exit 0, the case runs |
| AC7 | R8 | Given a document that was live before the send, its row's hidden text says "skipped, already queued" (or translating); given a document the panel just queued, the hidden text says only "queued" (or translating) and never "skipped". | `DocumentRow` component test and the existing "keeps the skip in the row's accessible text" test, kept | exit 0, the cases run |
| AC8 | R7 | Given the list read after a send, then polling runs while any row is live and stops once none is live (a failed or finished run does not poll). | the existing polling tests in `entities/translation/queries/__tests__` and `bulkPanel.runs.test.tsx`, re-run unchanged, plus the "one read" refetch case | exit 0, no case removed |
| AC9 | R9 | Given a send that queues two of three selected documents and the next read marking them queued, then "Translate · N" and the bar line show the one document still to queue, while the panel title and the restore label "Show · N selected" still count all three. | panel test | exit 0, the case runs |
| AC10 | R4 | Negative: given a document whose last run succeeded (no run on the wire), then its row shows no mark and no "Failed". | `documentRows` model test | exit 0, the case runs |
| AC11 | R2 | Negative: when the server fails, the selection is unchanged and the error shows. | the existing test "clears nothing when the server fails", kept as is | exit 0, the case runs |
| AC12 | R1 | Given Rebuild is confirmed, then the documents stay selected. | the rewritten rebuild test | exit 0, the case runs |
| AC13 | R10 | Given one document not queued and one up to date, then the notices read as today and "They stay selected." is true because every row is still listed. | panel test on the notice text and the row count | exit 0, the case runs |
| AC14 | R13 | Given a send that queued every document, then the dialog is still in the document and its rows are visible. | panel test replacing "closes the panel and empties the selection when every document was queued" | exit 0, the case runs |
| AC15 | R14 | `scenarios/editor-translates-in-bulk.md` no longer says the drawer closes after Translate, expects the rows with their states and the Failed hint on two lines; the other scenarios that name the selection after Translate are read and aligned. | read of the scenario files, and the scenario walked on the stand with `walk-scenarios` (the two-line bubble and the live refresh need a real browser) | file read: no text about closing or leaving; stand walk: every expected value matched. If the stand cannot be run the criterion is `not-verified` |
| AC16 | R4, R5 | The bubble breaks a string on `\n` without changing the single-line hints elsewhere. | browser check in the same stand walk as AC15 (jsdom has no layout); the existing `Hint` tests re-run | stand: two lines seen; tests exit 0. Not run without the stand: `not-verified` |
| AC17 | — | No type errors and no new lint findings in the changed files, and the whole translator suite is green. | `bun run check-types` and `bunx vitest run` in `packages/payload-plugin-translator`; `bunx ultracite check` on the changed files | all exit 0 |

## Pre-flight

Run on the untouched tree (branch `feat/translator-run-status-strip`).

- AC17 parts: `bunx vitest run src/client/widgets/bulk-translation-dashboard src/client/entities/translation` passes now (60 files passed, 1 skipped, 638 tests passed); `bun run check-types` exits 0. Classification: invariant, passes now.
- AC11, AC8 (existing cases), AC7 (existing skip test), AC6 (gate): the existing tests pass now. Classification: invariant.
- AC1, AC2, AC12, AC14: the three current tests of the block "what happens to the selection after Translate" pass now asserting the opposite (selection cleared, panel closed). Classification: change; the criteria cannot pass until those tests are rewritten, and the new assertions fail on the current code (the selection is emptied by `leave`, the dialog closed by `onDone`).
- AC3, AC4, AC5, AC9, AC10, AC13: no test with these names exists, so they fail now by absence; AC4 and AC10 also need `failedLinesOf` and the failed note, which do not exist. Classification: change.
- AC15: `scenarios/editor-translates-in-bulk.md` line 30 reads "After step 4, the drawer has closed" — the read check fails now. Classification: change.
- AC16: not run now; needs the stand. Classification: change, recorded as it would be seen without the bubble rule (one run-on line).

## Risk notes

- Risk: low. The change is local to the bulk panel widget, one pure function in the translation entity and one CSS line on the shared bubble. No server, wire or data change.
- Size: small — low risk, no schema, data or migration change, no unit that owes callers a written contract, no escalation, no new dependency.
- The bubble rule `white-space: pre-line` is shared by every `Hint`; a hint whose text already contained a newline would change. A search of `Hint` callers found none that pass a newline; the builder re-checks.
- A short window after a send: the mutation resolves, then the list read refetches. In that window the queued documents still read as not live and Translate is enabled; pressing again is answered by the server as `busy` and shown in the existing "not queued" line. Accepted, since the refetch is started by `useRefreshTranslation` in `onSettled`.
- The selection grows stale across sends; clearing stays the editor's action (Clear selection), as the definition says.
- A failed document counted in "Translate · N" is a retry; the bar wording is unchanged and does not say "first translation".

## Open questions

1. [non-blocking] Whether a document with one failed and one live locale should show both marks. Recommended: no, live wins until the live runs end (decision 3).
2. [non-blocking] Whether rows should sort by state. Recommended: no, selection order, so rows do not move under the cursor on each refresh (decision 7).
3. [non-blocking] Long provider messages. Recommended: wrap inside the 280 px bubble, no truncation (decision 6).
4. [non-blocking] The stand walk of AC15 and AC16 needs `apps/dev` running on a throwaway database. Recommended: run it in the verification step; if it cannot run, leave both `not-verified`.

## Decisions by the owner

2026-12-17 — decided by the owner: the panel stays open after every document was queued; the auto-close and the `onAllQueued` / `onDone` wiring are dropped and `editor-translates-in-bulk.md` is rewritten. Reason: the editor must watch the rows, which the close would hide.
2026-12-17 — approved by the owner: build as written.
