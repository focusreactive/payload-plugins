# The bulk panel keeps its document list after Translate and shows each row's run state

Source: 2026-12-17-bulk-list-keeps-states.source.local.md
Next: sp-task

## Problem

After an editor presses Translate in the collection bulk panel, every document that was queued disappears from the panel's list (the "one-way selection" of 2026-12-09, requirement R20 and AC23 of `2026-12-09-the-bulk-panel-on-shared-parts.task.md`, decision D6 of its design). The editor loses sight of what was sent and cannot see it progress or fail. The wanted behaviour is the reverse: the list stays, and each row shows its own run state (queued, translating, failed) and keeps refreshing while runs are live. The panel's header and the strip above the list already show these states as counts; the rows should show them per document.

## Requirements

- R1 (in) After Translate or Rebuild, the documents that were queued stay in the panel's selection and in its list, each with its run state.
- R2 (in) The panel no longer removes queued documents from the selection after a send. A refused or busy document stays as it does today.
- R3 (in) Sending again with the list kept is safe: a document with a live run is skipped by the batch, as `batchOf` does today.
- R4 (in) A row shows "Failed" for a document whose last run failed or did not start. Today only live runs (queued, translating) are mapped to a row note.
- R5 (in) The Failed row's hover hint lists one line per failed locale: "<locale> — <message>". A not-started locale reads "Not started: <failedLocale> failed first", the wording the list chips already use.
- R6 (in) A failed document is not live: the next send queues it again (retry); it is counted in the Translate count and is not skipped.
- R7 (in) The rows' states refresh after a send and keep refreshing while any run is live, so Queued, Translating, then Failed or done show without a reload. A document whose run finished successfully shows no run state.
- R8 (in) The row's visually hidden text separates two cases: "skipped, already <state>" for a document that was live before the send, and a plain state word for a document the panel just queued. Today one text covers both and is wrong for the second.
- R9 (in) [inferred] The "Translate · N" count, the gate and the header title count only documents that will be queued (not live, not unavailable), so after a send the count falls as the queued documents turn live — rests on: `batchOf` already splits queue from skipped and `translateGate` reads `batch.queue`; no new rule, only a consequence of R2 to confirm in a test.
- R10 (in) [inferred] The "not queued" and "up to date" notices keep their words; "They stay selected" now holds for every document, so the notice still reads true — rests on: `notQueuedLine` and `upToDateLine` only count the server's answer, they do not depend on removal.
- R13 (in) The panel stays open after a send, also when every document was queued; the auto-close and the `onAllQueued` / `onDone` wiring are removed, so the editor watches the rows.
- R14 (in) The scenario `editor-translates-in-bulk.md` is rewritten to the new behaviour (the panel stays open, the rows show their states); the other scenarios that mention the selection after Translate are read and aligned.
- R11 (out) [inferred] Changing the server, the wire types, or the polling interval — rests on: the wire already carries the failed message and failedLocale, and the list read already polls while runs are live.
- R12 (out) [inferred] Changing what Clear selection, Add all and the per-row remove button do — rests on: they act only on the editor's own click and never depended on the removal after a send.

Non-functional scan: performance — N/A, no new request (the existing list read is reused); security / access — N/A, read-only display of data the panel already fetches; accessibility — relevant, the row state is conveyed by text, not by the dot alone, and the failed lines must be reachable without hover (see open question 3); i18n — N/A, the panel's words are English literals as today; observability — N/A.

## Codebase map (all under `packages/payload-plugin-translator/src/client/`)

- `widgets/bulk-translation-dashboard/ui/useQueueSelection.ts` — the send; line 31 `leave(left.queued)` is the removal; line 35 calls `onAllQueued` when nothing was refused, busy or up to date.
- `widgets/bulk-translation-dashboard/ui/useCollectionRunBar.ts` — wires `leave: selection.writes.remove` and `onAllQueued: onDone`; builds the notice and the bar line from `batch.queue`.
- `widgets/bulk-translation-dashboard/ui/CollectionPanel.tsx`, `BulkPanelHost.tsx` — `onDone` is `close`: the panel closes when every document was queued. This is the other thing the one-way selection rests on (open question 1).
- `widgets/bulk-translation-dashboard/model/queuedDocuments.ts` — `queuedDocuments` (queued vs not queued from the answer), `notQueuedLine`, `upToDateLine`. `queuedDocuments` returns `queued`, which only `leave` consumed; the `notQueued` count stays needed.
- `widgets/bulk-translation-dashboard/model/documentRows.ts`, `DocumentRows.types.ts`, `ui/DocumentRow.tsx`, `ui/SelectedDocuments.tsx`, `ui/DocumentsSection.tsx` — row data (`note: LiveKind | "unavailable" | null`), the visually hidden "skipped, already {note}" text, the `.live`/`.muted` styles in `ui/styles.module.scss`.
- `entities/translation/model/collectionBatch.ts` — `liveKindsOf` (live docs only, `LiveKind = "translating" | "queued"`), `batchOf(selected, removed, live)`. The live set passed to `batchOf` must stay live-only (R6), so failed detail cannot ride in the same map's keys.
- `entities/translation/model/listChip.ts:22` — existing wording "Not started: X failed first" and the per-locale failed message for the list chips (reuse for R5).
- `entities/translation/model/documentPanelStatus.ts` — `isLiveRun`, `hasLiveRun`.
- `types/wire/RunState.ts`, `types/wire/ListTranslationState.ts` — failed carries `message`; not-started carries `failedLocale`; a succeeded run carries no run.
- `entities/translation/queries/useSelectionListState.ts`, `polling.ts` — the panel's list read: one query per 100-id chunk, `refetchInterval` 20 s while any locale of the chunk has a live run, refetch on window focus. `queries/useRefreshTranslation.ts` invalidates every `translation` key; `useQueueListTranslation` calls it in `onSettled` (`mutations/useQueueDocumentTranslation.ts`), so the list read refetches right after a send. Both the plain and the counted list keys sit under that root.
- `shared/ui/Hint` (Radix tooltip, takes `text: string`; its bubble has no line-break rule), `shared/ui/RunMark` (`queued` ring, `translating` pulsing dot, `failed` red dot), `widgets/.../ui/RunMarks.tsx` (counts use `Hint`).

Reuse: `RunMark` already draws `failed`; `RunMarks` shows how a state word, a mark and a hint combine; the list chip wording for failed and not-started.

Constraints that rest on the one-way selection (found by search):
- Test `ui/__tests__/bulkPanel.bar.test.tsx`, block "what happens to the selection after Translate": four tests assert the removal ("clears the queued documents and keeps the refused and the busy ones", "closes the panel and empties the selection when every document was queued", "clears the documents after a rebuild too"; "clears nothing when the server fails" stays true). All three must be rewritten to the new contract.
- `model/__tests__/queuedDocuments.test.ts` — its `queued` cases fall with the field if it is dropped; `notQueued` cases stay.
- `model/__tests__/documentRows.test.ts` — the row note type widens (R4).
- `scenarios/editor-translates-in-bulk.md` line 30 ("After step 4, the drawer has closed") rests on close-on-all-queued; `scenarios/translate-ticked-rows.md`, `close-and-reopen-the-panel.md`, `bulk-count.md` should be read by the next step for wording about the selection after Translate.
- The plan of 2026-12-09 (R20, AC23, D6 and design line 315, "queued documents leave the selection") is superseded by this task; it is a decision of the owner, changed deliberately.
- Not resting on it: Add all, Clear selection and the per-row remove only write to the selection by the editor's own action; the follower of the list's ticks (`useFollowEditorTicks`, test `followListSelection.test.tsx`) never depended on `leave`. The list rows' ticks never followed removal, so the list stays ticked either way.
- Side effect to handle: with a kept list, "Add all" and the follower re-adding the same documents is harmless, but a document that was queued and stays selected will keep counting in the panel header title ("N pages") and the restore label "Show · N selected".

Prior art: `2026-12-15-bulk-run-status-strip*.md` (strip and header marks), `2026-12-17-run-indicator.md` (the `RunMark` dot), `2026-12-17-tooltips-unify.md` (the one `Hint` look), `2026-12-14-bulk-retry-failed.*` (retry semantics). No earlier attempt to keep the list found in `git log`.

## External dependencies

none.

## Acceptance criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1, R2 | Given three selected documents and a send that queues all of them, when the answer arrives, then the selection still holds the three ids and the list shows three rows. | panel test in `bulkPanel.bar.test.tsx` (selection read from the fake repository) |
| AC2 | R2 | Given a send with one refused and one busy document, when the answer arrives, then all documents stay selected and the line "2 pages not queued … They stay selected." shows. | the same test file |
| AC3 | R1, R7 | Given a document queued by the send whose read then answers a queued run, then its row shows "Queued" with the ring; when a later read answers running, the row shows "Translating" with the pulsing dot; when a later read answers a failed run, it shows "Failed" with the red dot — with no reload. | panel test over a fake repository whose list read changes between answers; time advanced past the polling interval |
| AC4 | R4, R5 | Given a document whose locales de (failed, message "Provider said no") and fr (not-started, failedLocale de), then its row shows Failed and its hint reads two lines: "de — Provider said no" and "fr — Not started: de failed first". | model test for the row data plus a component test of the hint text |
| AC5 | R6 | Given a selected document whose last run failed and one that is queued, when Translate is pressed, then the request carries the failed document only and the bar count counted it. | panel test on the `enqueue` call body |
| AC6 | R3 | Given a kept list in which every document is live, then the Translate count is 0, Translate is blocked with a reason, and no request is sent. | panel test (gate) |
| AC7 | R8 | Given a document that was live before the send, then its row's hidden text says it is skipped because it is already queued or translating; given a document the send just queued, its hidden text says only that it is queued or translating, never "skipped". | component test of `DocumentRow` by text |
| AC8 | R7 | Given the list read after a send, then the polling runs while any row is live, and stops once none is live and none is queued. | `readHooks`-style hook test with fake timers; extends the existing list-state tests |
| AC9 | R9 | Given a send that queues two of three selected documents and the next read marking them queued, then "Translate · N" and the header title show the documents still to queue, and the header's "selected" count still shows all kept rows. | panel test |
| AC10 | R4 | Negative: given a document whose run is succeeded (no run on the wire), then its row shows no state mark. | model test (`documentRows`) |
| AC11 | R2 | Negative: when the server fails, the selection is unchanged and the error shows (as today). | the existing "clears nothing when the server fails" test, kept |
| AC13 | R10 | Given one document not queued and one up to date, then the notices read as today and the stay-selected sentence is true because every row is still listed. | panel test on the notice text |
| AC14 | R13 | Given a send that queued every document, when the answer arrives, then the panel is still open, its rows are visible, and no close was called. | panel test (replaces "closes the panel and empties the selection when every document was queued") |
| AC15 | R14 | The scenario `editor-translates-in-bulk.md` no longer says the drawer closes after Translate and expects the rows with their states. | read of the scenario file in review; `walk-scenarios` on the stand |
| AC12 | R1 | Given Rebuild is confirmed, then the documents stay selected the same way. | the rewritten rebuild test |

## Open questions

1. **What the panel does when every document was queued** *[resolved]* — answered, see Decisions by the owner.
2. **A document with one failed locale and another still queued or running** *[non-blocking]* — it counts as live, so the row shows Queued or Translating and the failed locale's line is not shown. Recommended: live wins; the failed line appears when the live runs end. Matters because: showing both needs a second mark on a row.
3. **How the failed lines reach a keyboard or touch user** *[non-blocking]* — `Hint` opens on hover and focus but takes a single string and its bubble does not break lines. Recommended: put the lines also in the row's visually hidden text (so a screen reader reads them) and make `Hint` break lines (a line-break rule on the bubble, or a node as text). Matters because: the failed message is the only place the reason shows.
4. **The long message** *[non-blocking]* — a provider message can be long. Recommended: rely on the bubble's 280 px max width and wrapping; no truncation. Matters because: a very long line would make a tall bubble.
5. **Row order** *[non-blocking]* — rows keep the selection's order; no sort by state. Recommended: keep. Matters because: sorting by state would reshuffle rows under the cursor on every refresh.

## Decisions by the owner

2026-12-17 - decided by the owner: the panel stays open after every document was queued; the auto-close and the `onAllQueued` / `onDone` wiring are dropped and `editor-translates-in-bulk.md` is rewritten. Reason: the editor must watch the rows, which the close would hide.

## Risks and constraints

- The list state read is chunked by 100 ids and the counted read is only asked while the selection is within `maxDocumentsPerRequest`; a selection above the limit reads without counts. Row states do not depend on counts.
- A failed document counted in "Translate · N" is a deliberate retry; the bar note and the strip's Retry failed button already offer the same action, so the wording on the bar must not imply a first translation.
- Kept documents make the selection grow stale across sends; the editor clears it by hand (Clear selection). Out of scope to add auto-clear.

## Readiness

Open `[blocking]` questions: 0. IN requirements with no criterion: 0. Soft: only the hint's line-break method (question 3).

## Suggested next step

Ready for `/sp-task` (structure only; no architecture vector: no data model, contract or concurrency change; `ui-state` in a light way, the row state's source is the existing list read).
