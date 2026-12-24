Build step: /Users/FocusReactive/Documents/Projects/payload-plugins-run-status-strip/packages/payload-plugin-translator/docs/plans/2026-12-15-bulk-run-status-strip.md #2

# Bulk run status strip, step 2: the strip

Paths are under `packages/payload-plugin-translator/src/client/` unless stated. "Plan AC" names a criterion of the plan.

## Requirements / Task restatement

Build the strip above the collection list: the marks (queued, translating, failed), the Retry button, Cancel as an icon button, Translate inside the same box, and the idle state in which Translate stands alone. It reads the one `useCollectionRuns` query built in step 1 and calls `useRetryCollectionTranslations`. The panel header (step 3) is out of scope, but the marks component is built so step 3 reuses it.

"Live document" means a document with at least one pending or running entry. "Failed" means the retry count, never failed entries in `docs`.

## What already exists

- Platform: `title` and `role="group"` are native; nothing to build for them.
- Installed: TanStack Query (`useCollectionRuns`, the retry mutation, step 1); `classnames` for class lists.
- Project: `ReasonedButton` with `$isIconButton` (cancel and retry buttons, busy and refusal reasons for free); `TranslateButton` / `PanelToggle` (Translate, its icon); `useActionError` (error text); `plural`; the `CancelProblem` and `.error` styles (note and error style); `TranslationStatusCell` `lookOf` and its `.queued`, `.translating`, `.failed` classes (glyphs and colours, read for values; see decision 3); `CloseIcon` (the x); the step-1 selector and mutation.
- Missing: a retry glyph. No icon in `shared/lib/assets/icons` draws one.
- Verdict: extend these; one new icon, three new components, no dependency.

## Decisions

1. **The strip is one component, `RunStatusStrip`, which `BulkPanelHost` renders in place of today's separate `CancelQueued` and `PanelToggle`.** It calls `useCollectionRuns` once and passes the result to `CancelQueued` as a prop (`live`), so Cancel, the marks and Retry read one observer. It takes `collection`, `words`, `list` and the Translate toggle as `children`. Rejected: each control calling `useCollectionRuns` itself (R11 asks for one read; the same cache would serve it, but three call sites would each repeat the "no data yet" rule). Rejected: `BulkPanelHost` calling the hook (it is already the widest component of the widget and sits at the size ceiling's edge). Cites: plan "Data on the client", the size test.
2. **Box or bare is decided in one place.** The strip shows a mark when the count is above zero. With no mark (including while the first read has not answered, or failed: plan open question 3), it renders `children` bare: no fill, no rule, no group role. With at least one mark it renders one box, `role="group"` labelled "Translations in this collection": marks, then a rule, then Cancel, Retry, `children` (Translate). The rule and the box therefore appear exactly when a mark does (R8). Rejected: always rendering the box and hiding it with CSS (an empty labelled group would still reach assistive technology).
3. **Marks are `RunMarks`, a list of up to three items, not buttons.** Each item: the glyph (`aria-hidden`), the count, visually hidden text ("queued", "translating", "failed"), and a native `title` ("N document(s) queued", "N document(s) translating now", "N document(s) failed", through `plural`). A zero mark renders nothing. It takes `CollectionRuns` and nothing else, so the panel header (step 3) reuses it. Colours: the design says the marks reuse the chip classes of `TranslationStatusCell`. Those classes live in that widget's stylesheet, and a widget may not import another widget's styles, so `RunMarks` declares its own `.queued`, `.translating`, `.failed` classes whose values are copied from the chip classes (variables only). Rejected: lifting the chip classes to `shared/` (changes a widget this step does not touch, for three colour declarations); a second copy is the cost, named here. Cites: the layers rule, plan "Marks".
4. **Cancel becomes an icon button, same component, new labels.** `CancelQueued` keeps its target logic and `CancelViewStep`. Its button becomes `ReasonedButton` with `$isIconButton`, the `CloseIcon`, and `aria-label` and `title` set to one text from `cancelLabelOf`: no ticked rows (view target) "Cancel queued and running (N)" with N = `live.data.liveIds.size`; ticked and live "Cancel N ticked"; refused: the `refusalOf` reason, with `aria-disabled` as `ReasonedButton` already sets. N for the ticked target stays the count of ticked live documents. Behaviour (ticked cancels at once, view opens the dialog, hidden when nothing live, gated by `abilities.cancel`) is unchanged. The existing tests that find the button by its old name change to the new names; no behaviour assertion changes. Rejected: keeping a text button inside the box (the design shows an icon).
5. **Retry is `RetryFailed`, an icon button; its note and error live in the strip, not in the button.** After a retry that puts every failed run back, `failed` drops to 0 and the button (shown while `failed > 0`) unmounts; a note held by the button would vanish with it. So `useRetryFailed(collection)` (hook, one file) owns the mutation, `useActionError` and the note text, and the strip renders the button from it and the note beside the box (a `role="status"` span in the toolbar, styled as `.error` is today, left of the box like `CancelProblem`). Errors render as `role="alert"` with the server message, like cancel errors. One click sends `retryCollection(collection)` at once, no dialog; the button is `busy` while the request runs; title and accessible name "Retry N failed", N = `failed`. Note text: "N put back on the queue." plus " M could not be retried." when `skipped > 0` plus " More remain: retry again." when `more`; the plural of "N put back" counts runs, as the server answers (written as "N put back on the queue", not "N documents"). Rejected: the note inside `RetryFailed` (lost on unmount, above); a toast (the cancel flow uses inline text). Cites: plan "Retry".
6. **One new icon, `RetryIcon`,** in `shared/lib/assets/icons/`, beside `CloseIcon`, drawn the same way (an `svg` using `currentColor`). Rejected: a text glyph "↺" (renders at font-dependent size and looks unlike the neighbouring SVG icons).
7. **Styles.** The box, rule, icon-button chrome (border `--theme-elevation-250`, fill `--theme-input-bg`) and mark classes go in a new `runStatus.module.scss` beside the components, not into the already 228-line `styles.module.scss`. Fill `--theme-elevation-50`, radius `--style-radius-m`, no border or shadow, gap `calc(var(--base) / 4)`; the fill drops below `@include small-break` the way Payload's search bar does. Marks 20px high, 12px text. Variables only.
8. **Barrel.** `entities/translation/index.ts` gains `useRetryCollectionTranslations` (its consumer is now `useRetryFailed`, outside the entity, as the barrel test requires). `src/index.ts` is untouched.
9. **Test doubles.** The strip's tests use `renderBulkWorld` and the in-memory repository. Three scenarios are not expressible by the world today, and each gets its own means:
   - a retry answer with `skipped > 0` and `more = true`, and a 501: `vi.spyOn(repository, "retryCollection")` with `mockResolvedValue({ queued: 2, skipped: 1, more: true })` and `mockRejectedValue(new ApiRequestError("http", "...", { status: 501 }))`, the way the suite already spies `enqueueList` and `cancel`;
   - `retry` absent: `BulkWorld` gains `retryServed?: boolean` (default true), which sets `servesCancelAndRunNow: false` in the world's rules; the stub then leaves `retry` out of the collection status, as it does for a runner that cannot retry;
   - failed and running documents: already seedable (`run: { status: "failed" | "running" | "queued" }`).
   The stub's `retryFailed` answers `skipped: 0, more: false` only; that is why the two answers above are spied rather than modelled.

Placement: components in `widgets/bulk-translation-dashboard/ui/` (`RunStatusStrip.tsx`, `RunMarks.tsx`, `RetryFailed.tsx`, `useRetryFailed.ts`, `runStatus.module.scss`), icon in `shared/`, nothing in `entities/` but the barrel line.

New surface: `RunStatusStrip`, `RunMarks` (callers: the strip now, the panel header in step 3), `RetryFailed`, `useRetryFailed`, `RetryIcon`. `RunMarks` has its second caller in the plan's step 3, not in the code today; it is kept separate from the strip for that reason and for the size ceiling. No new export from `src/index.ts`. Shape check: no field added to a published type; `RunMarks` takes one value; `BulkWorld.retryServed` is optional by design (default is today's behaviour). The one trigger that fired, an optional field, is a test option with one reader.

Written contract owed to callers: none new; the retry answer's contract is step 1's.

Escalate: no; one widget, no new seam.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R8 (plan AC4) | With a queued document the strip shows a queued mark and Translate; a zero mark is not drawn; with no live document and no failed count only Translate renders: no group, no rule, no Cancel, no Retry; while the first read has not answered, the same | new `widgets/bulk-translation-dashboard/ui/__tests__/runStatusStrip.test.tsx` over `renderBulkWorld`: `bunx vitest run src/client/widgets/bulk-translation-dashboard/ui/__tests__/runStatusStrip.test.tsx -t "marks"` | exit 0, the cases run |
| AC2 | R2, R9 (plan AC9) | The strip has `role="group"` named "Translations in this collection"; each mark has the title ("N document(s) queued" / "translating now" / "failed") and the hidden text; marks are not buttons; one document with a queued and a running locale counts once, as translating | same file, `-t "group"` | exit 0, the cases run |
| AC3 | R3 (plan AC3) | With `retry` absent (`retryServed: false`) there is no failed mark and no Retry button, though a failed run is seeded; with `retry` present and a failed document the mark and the button show and agree ("Retry 1 failed") | same file, `-t "retry absent"` | exit 0, the cases run |
| AC4 | R4 (plan AC5) | Cancel is a button named, and titled, "Cancel queued and running (N)" with nothing ticked, "Cancel N ticked" with live ticked rows, and the refusal text with `aria-disabled="true"` when no ticked row is live; its behaviour is unchanged (ticked cancels at once, the view opens the dialog, hidden when nothing is live) | the existing cancel tests in `BulkTranslationDashboard.test.tsx` and `bulkPanel.shell.test.tsx`, updated to the new names, plus a `title` assertion in the strip file: `bunx vitest run src/client/widgets/bulk-translation-dashboard/ui/__tests__ -t "Cancel"` | exit 0, the cases run |
| AC5 | R5, R6 (plan AC6) | One click on Retry calls `retryCollection("pages")` once with no dialog and shows "N put back on the queue."; with `skipped: 1, more: true` it shows "... 1 could not be retried. More remain: retry again."; the button is `aria-busy` while the request runs; the note stays after the answer empties the failed count and the button goes | same file, `-t "retry sends"`, with `vi.spyOn(repository, "retryCollection")` | exit 0, the cases run |
| AC6 | R5 (plan AC7) | A 501 and any other failure of the retry call show the server message as an alert, and the button is operable again | same file, `-t "retry fails"`, `mockRejectedValue(ApiRequestError 501)` and a plain `Error` | exit 0, the cases run |
| AC7 | R10, R11 | Cancel, the marks and Retry read one `getCollectionStatus` for the collection (a spy counts one call on mount); after Translate settles the marks update without waiting for the poll | same file, `-t "one read"` | exit 0, the cases run |
| AC8 | R1 | The existing bulk panel tests still pass | `bunx vitest run src/client/widgets` | exit 0, all 39 files |
| AC9 | R6 (plan AC12) | Types hold for every changed and new file; `src/index.ts` has no diff; the size ceilings hold; lint adds no finding in the changed files; no hard-coded colour in the new stylesheet | `bun run check-types`; `git diff -- src/index.ts` empty; `bunx vitest run src/__tests__/a-file-stays-small-enough-to-read.test.ts`; `bunx ultracite check <changed files>`; `grep -nE '#[0-9a-fA-F]{3,6}|rgb\(' src/client/widgets/bulk-translation-dashboard/ui/runStatus.module.scss` empty | exit 0; empty diff; size test exit 0; no new finding; no match |
| AC10 | R10, R12 (plan AC11) | The box looks like Payload's search bar in the light and dark themes and in a narrow window (fill drops), marks and buttons legible | walk in `apps/dev`, steps 1-6 of the plan's Verification (needs the running app; no test below it sees colour or layout) | each step observed as written; recorded as not-verified if the stand cannot run |

## Pre-flight

Run from `packages/payload-plugin-translator` against the untouched tree.

- AC1, AC2, AC3, AC5, AC6, AC7: `bunx vitest run src/client/widgets/bulk-translation-dashboard/ui/__tests__/runStatusStrip.test.tsx` finds no file, exit 1. Change. Red by absence; the red step in the build stubs the components (rendering nothing) so each case fails on its assertion, not on an import.
- AC4: the existing cancel tests pass today under the old names (invariant for behaviour); the new names and the `title` assertion do not exist, so the name-bearing cases fail once the tests are moved to the new names, before the component changes. Change.
- AC8: `bunx vitest run src/client/widgets src/__tests__/a-file-stays-small-enough-to-read.test.ts`: 39 files, 439 tests, passed. Invariant.
- AC9: `bun run check-types` exit 0, size test 4 passed, `src/index.ts` untouched. Invariant. The stylesheet does not exist yet, so its grep is empty trivially; it matters after the build.
- AC10: not run (needs the stand). Not-verified until the walk.

## Risk notes

- Risk: low. Client-only UI over a tested query; no data, auth or shared server code changes; the retry call is step 1's.
- Size: normal. A published-shape change to the widget's tree, three new components, a changed accessible name that eleven existing assertions depend on, and a test-double option; the light path does not apply.
- `BulkPanelHost.tsx` and `CancelQueued.tsx` are near the statement ceiling; the strip, marks and retry hook are separate files for that reason, and `CancelQueued` loses its own query call, so it shrinks.
- The three-class colour copy in decision 3 can drift from the list chips; accepted and named. If it drifts, lifting the classes to `shared/` is the fix.
- AC10 needs the running stand; the dark theme and narrow window are not seen by any unit test.

## Open questions

1. [non-blocking] Panel header placement and text (plan question 1): step 3's work. Recommended: as the plan says.
2. [non-blocking] Retry while a retry is in flight (plan question 2): the button is busy while the request runs; no extra guard. Recommended: as stated.
3. [non-blocking] Marks while the first read loads or fails (plan question 3): decided here as "no marks, Translate alone" (decision 2); the existing "Couldn't check for queued runs" alert in `CancelQueued` still shows on a failed first read. Recommended: keep.
4. [non-blocking] The retry note counts runs ("N put back on the queue"), as the server answers, while the marks count documents. Recommended: keep the plan's text as written; the number can differ from the failed mark when a document has several failed runs.
5. [non-blocking] Where the note sits ("beside the strip"): left of the box in the toolbar, outside it, so it survives the box going away (decision 5). Recommended: keep.

## Decisions by the owner

2026-12-15 - decided by the owner: the design in the task definition (layout, marks, actions, scope) is approved as written; every item in its Decisions section stays as is.
2026-12-16 — approved by the owner: build as written.
2026-12-16 - build deviation, non-blocking: the design-rules test allows `$isIconButton` and the `CloseIcon` import only under `shared/ui/`, so the icon-button chrome of decisions 4, 5 and 7 lives in a new shared part, `shared/ui/ReasonedIconButton` (icons `close` and `retry`, callers: Cancel and Retry), not in `runStatus.module.scss`. Behaviour and names are as decided.
2026-12-16 — decided by the owner: the marks and the icon buttons show Payload's Tooltip (shared Hint) instead of the native title; the list column chips keep title for now.
2026-12-16 — decided by the owner: the results and errors of the strip's Retry and Cancel show as Payload toasts (success, warning when some were skipped or more remain, error otherwise) instead of inline text, which shifted the strip; the failed status read stays inline with its retry button. This replaces decision 5's inline note.
2026-12-16 — decided by the owner: a failed status read shows as its own line below the strip row ("Couldn't check for queued runs. Try again"), for every user who sees the strip, whenever the last read failed; marks from the last good read stay above it.
2026-12-16 — decided by the owner: Cancel's toasts follow Retry's (success when all stopped, warning when some were refused, error when none or on failure); a refused button whose name is its reason carries no duplicate description.
