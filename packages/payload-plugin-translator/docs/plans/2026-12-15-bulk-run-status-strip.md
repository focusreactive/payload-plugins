# Bulk run status strip

Source: 2026-12-15-bulk-run-status-strip.source.local.md
Next: sp-task

## Problem

After Translate in the collection bulk panel, an editor cannot tell how many documents were queued, how many are translating and how many failed. The panel closes on a successful send, so it cannot carry that answer. The collection retry route (this branch, `ENDPOINTS.collectionRetry`) has no admin UI yet.

## Result

A compact strip above the collection list, in the `beforeListTable` slot, shows the state of translation runs across the whole collection and holds the actions on them: cancel, retry, translate. The bulk panel header shows the same counts.

Approved design: canvas "Translator admin — 1.0" (https://claude.ai/artifact/BQL5cWQYvfR5r7MDtQGX6c), boards "Run status — marks above the list", "Run status — the same marks in the panel" and "Run status — every state".

## Decisions

### Layout

- **One filled box.** The strip is one box styled like Payload's list search bar (`@payloadcms/ui/dist/elements/SearchBar/index.scss`): fill `--theme-elevation-50`, radius `--style-radius-m`, no border, no shadow, gaps `calc(var(--base) / 4)`. Other plugins share the `beforeListTable` container; the fill marks what belongs to the translator.
  - Order inside: marks → a vertical rule → icon buttons → Translate.
  - `◷ 4  ⟳ 1  ! 2  │  [×] [↺] [文A Translate · 3]`
- **Translate keeps its icon.** `PanelToggle` already renders `TranslateButton`, which always draws `LanguageTranslateIcon`. The box carries no other glyph.
- **Idle state has no box.** With no mark to show (nothing live, nothing retryable), Translate stands alone with no fill and no rule, as today.
- **The rule shows whenever at least one mark shows.** Translate is always right of it.
- **Small screens.** Below Payload's `small-break`, the fill drops, as the search bar's does.
- **Colours are Payload variables.** The canvas is drawn in the light theme. Code uses variables only:

  | Canvas | Variable |
  |---|---|
  | box fill `#f5f5f5` | `--theme-elevation-50` |
  | icon button border `#c4c4c4` | `--theme-elevation-250` |
  | icon button fill `#ffffff` | `--theme-input-bg` |
  | mark colours | the list chip classes in `TranslationStatusCell` (`.queued`, `.translating`, `.failed`) |

### Marks

- **Three marks, the list chip glyphs.**
  - ◷ queued
  - ⟳ translating
  - ! failed

  They reuse the glyphs and colours of `TranslationStatusCell.tsx` `lookOf`.
- **Size.** 20px high, 12px text.
- **Marks show; they do not act.** They are not buttons and take no click.
- **Unit: documents in the whole collection.** It is not pairs of document × locale, and not only the current page. The source is `GET` collection status (`CollectionStatus`), which already spans the collection and only documents the caller may read.
- **One document, one mark.**
  - A document with at least one `running` entry counts as ⟳.
  - Otherwise, a document with at least one `pending` entry counts as ◷.
  - So ◷ + ⟳ equals the number of live documents, which is what Cancel acts on.
- **The failed mark comes from the retry count.**
  - ! uses `CollectionStatus.retry.documents`, the same computation the retry route uses, so the mark and the button always agree.
  - Failed entries in `docs` are never counted for it: they include failures a later run superseded.
  - With `retry` absent (runner without retry, or a caller without the bulk right), there is no ! mark and no Retry button.
  - A failure still shows on its row in the Translations column.
- **A zero mark is not drawn.**
- **Tooltips.**
  - Native `title`, as the list chips do (`Tag.tsx`, `TranslationStatusCell.tsx`). Text:
    - "N document(s) queued"
    - "N document(s) translating now"
    - "N document(s) failed"
  - Each mark also carries visually hidden text: "queued", "translating", "failed".
  - The strip has `role="group"` and the label "Translations in this collection".

### Cancel

- **The button.** `CancelQueued` becomes an icon button (×), built on `ReasonedButton` with `$isIconButton`. Its accessible name and its `title` are the same text.
- **What it says.**
  - No ticked rows: "Cancel queued and running (N)", with N the live document count. The cancel acts on queued and running runs alike (`CancelQueued.tsx` refusal "…has a queued or running run").
  - Ticked rows: "Cancel N ticked".
  - When it cannot act, the refusal reason from `refusalOf` replaces the text, and the button is `aria-disabled`.
- **Behaviour is unchanged.** Ticked rows cancel at once. The whole view opens the existing `CancelViewStep`. The button is hidden when nothing is live. `abilities.cancel` still gates it.

### Retry

- **The button.**
  - An icon button (↺), right of × and left of Translate.
  - Shown when `retry.documents > 0`.
  - Always acts on the whole collection, ticked rows or not.
  - Title: "Retry N failed".
- **No confirmation.** A click sends the retry at once. Retry deletes nothing: it only puts failed runs back on the queue, and Cancel takes them off again. Translate queues work without a confirmation too. The button is busy while the request runs.
- **The call.**
  - `POST` `ENDPOINTS.collectionRetry` (`/retry/:collection_slug`).
  - Answer: `CollectionRetryResponse = { queued, skipped, more }` (`types/wire/ActionBodies.ts`). `queued` and `skipped` count runs, not documents.
- **The result.** A short note beside the strip, in the cancel flow's style:
  - "N put back on the queue."
  - Add " M could not be retried." when `skipped > 0`.
  - Add " More remain: retry again." when `more`.
- **Errors.** A `501` (runner cannot retry) or any failure shows the server message the same way cancel errors show.
- **Client pieces.** All new; none exists on this branch:
  - `HttpTranslationRepository.retryCollection(collection)` and the matching repository interface;
  - a mutation `useRetryCollectionTranslations`, which refreshes all translation queries on settle, as `useCancelTranslations` does;
  - `RetryFailed.tsx` in `widgets/bulk-translation-dashboard/ui`.

### Data on the client

- **Today.** `useCollectionLiveDocuments` reads `CollectionStatus` but keeps only `liveIdsOf`.
- **Change.** Add one selector, in `entities/translation/model/collectionStatus.ts`, that returns:
  - queued documents,
  - translating documents,
  - live ids,
  - the retry count.

  Cancel, the marks and Retry all read that result from the one query.
- **Refresh after Translate.** Queueing and cancelling already refresh on settle (`useQueueDocumentTranslation.ts`, `useCancelTranslations.ts`), so the marks update right after Translate without waiting for the poll. Retry does the same.
- **Polling.** It stays as is: every 20 s while anything is live, and stops when nothing is. A ! count left with nothing live is the last read. It is refreshed by any action and by reload.

### Panel header

- The bulk panel header shows the same marks in the same box, after the text "In this collection". The box carries the `LanguageTranslateIcon`. It has no buttons.
- The marks come from the same query.

## Out of scope

- The single-document Retry in the document panel. The server route `ENDPOINTS.retry` exists, but its client is a separate task.
- Making marks clickable, or filtering the list by state.
- Server changes. The server part on this branch is finished.

## Constraints

- Admin UI follows the `payload-plugin-ui` rules: Payload tokens and native-looking controls.
- Files stay under the package's size test (`src/__tests__/a-file-stays-small-enough-to-read.test.ts`: 80 statements, 8 functions). The marks and Retry are their own components, not additions to `BulkPanelHost.tsx`.
- `CancelQueued` labels change, so its tests change with them. Existing tests: `widgets/bulk-translation-dashboard/ui/__tests__/`.
- No new public export from `src/index.ts`.
- One pull request carries this branch's server work and this client.

## Verification

- **Unit tests.**
  - The selector: one document with mixed `pending` and `running` locales counts once, as ⟳.
  - Zero marks are hidden.
  - With `retry` absent there is no ! mark and no Retry.
  - Cancel titles, for none ticked, ticked and refused.
  - Retry sends on one click, with no dialog; the result note for `skipped` and `more`.
- **Walk in `apps/dev`.** Steps:
  1. Tick three pages and Translate. The panel closes and ◷ 3 shows at once.
  2. Wait for a run to start: ⟳ appears.
  3. Make a run fail, for example with an invalid provider key. ! N and ↺ appear.
  4. Retry. The note shows, and ! drops while ◷ rises.
  5. Cancel queued and running. The marks go, and Translate stands alone.
  6. Check the dark theme and a narrow window.

## Decisions by the owner

2026-12-15 - decided by the owner: the design above (layout, marks, actions, scope) is approved as written; every Decisions item stays as is.

## Requirements

- R1 (in) A strip above the collection list shows translation run state for the whole collection and holds Cancel, Retry and Translate.
- R2 (in) One document gives one mark: running wins over queued; queued plus translating equals the live document count.
- R3 (in) The failed mark and the Retry button both read `CollectionStatus.retry.documents`; with `retry` absent neither is shown.
- R4 (in) Cancel becomes an icon button whose title and accessible name carry the new texts (none ticked, ticked, refused); its behaviour is unchanged.
- R5 (in) Retry is an icon button acting on the whole collection, with no confirmation, a result note (queued, skipped, more) and server errors shown like cancel errors.
- R6 (in) The retry call is a new repository method, a mutation that refreshes translation queries on settle, and `RetryFailed.tsx`.
- R7 (in) The bulk panel header shows the same marks in the same box, without buttons.
- R8 (in) With no mark to show, Translate stands alone: no fill, no rule.
- R9 (in) Marks are not interactive; they carry native titles, hidden text and the group label.
- R10 (in) The strip is one box styled like Payload's search bar, using Payload variables only, fill dropped below `small-break`.
- R11 (in) One selector over `CollectionStatus` feeds Cancel, the marks and Retry from the one query; polling stays as is.
- R12 (in) [inferred] Dark theme keeps the strip legible - rests on: variables only, and the walk checks the dark theme.
- R13 (out) The single-document Retry in the document panel.
- R14 (out) Clickable marks, filtering the list by state.
- R15 (out) Server changes.

## Codebase map

Paths are under `packages/payload-plugin-translator/src/` (the design text omits the `client/` prefix).

- `client/entities/translation/model/collectionStatus.ts`: `liveIdsOf` only; the new selector goes here.
- `client/entities/translation/queries/useCollectionLiveDocuments.ts`: the one `CollectionStatus` query, `select: liveIdsOf`, polling via `POLL_INTERVAL_MS`.
- `client/entities/translation/api/HttpTranslationRepository.ts` and `model/TranslationRepository.ts`: no retry method yet; cancel is the pattern.
- `client/entities/translation/mutations/useCancelTranslations.ts`: pattern for the retry mutation. Test doubles that implement the repository: `__tests__/InMemoryTranslationRepository.fixture.ts`, `ThrowingTranslationRepository.fixture.ts`, `stub-world/http/*`, `TranslationRepository.contract.ts`.
- `client/widgets/bulk-translation-dashboard/ui/`: `CancelQueued.tsx`, `PanelToggle.tsx` (Translate button), `PanelHeader.tsx`, `BulkPanelHost.tsx`, `styles.module.scss`; tests in `ui/__tests__/`.
- `client/widgets/translation-status-column/ui/TranslationStatusCell.tsx` (`lookOf`): chip glyphs and classes to reuse.
- `client/shared/ui/ReasonedButton`, `IconButton`, `TranslateButton`; `client/shared/lib/utils/react/useActionError.ts`.
- Wire: `types/wire/CollectionStatus.ts` (`retry?`), `types/wire/ActionBodies.ts` (`CollectionRetryResponse`), `types/wire/endpoints.ts` (`collectionRetry`).
- Size test: `__tests__/a-file-stays-small-enough-to-read.test.ts`.
- Prior art: `2026-12-14-bulk-retry-failed.*` and `2026-12-15-bulk-retry-failed-server.*` plans (the server half, done).

## External dependencies

None. The retry route is this repository's own and is committed on this branch.

## Task steps

1. Data: the selector, `retryCollection` on repository and HTTP client, the mutation, test doubles - covers: R2, R3, R6, R11
2. The strip: marks, box, Retry button, Cancel as icon button, idle state - covers: R1, R4, R5, R8, R9, R10, R12
3. The marks in the panel header - covers: R7

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R2, R11 | A document with pending and running locales counts once, as translating; queued plus translating equals the live document count | unit test of the selector |
| AC2 | R3 | The failed count equals `retry.documents`; failed entries in `docs` are ignored | unit test of the selector |
| AC3 | R3, R5 | With `retry` absent there is no failed mark and no Retry button | component test |
| AC4 | R1, R8 | A zero mark is not drawn; with no marks only Translate renders, without fill or rule | component test |
| AC5 | R4 | Cancel title reads "Cancel queued and running (N)", "Cancel N ticked", or the refusal reason with `aria-disabled` | component test |
| AC6 | R5, R6 | One click on Retry sends the collection retry with no dialog and shows the note, with the skipped and more suffixes as applicable | component test with the stub repository |
| AC7 | R5 | A 501 or other failure shows the server message | component test with a throwing repository |
| AC8 | R6, R11 | After Translate, Cancel or Retry settles, the collection query is refetched | mutation test |
| AC9 | R9, R10 | The strip has `role="group"` labelled "Translations in this collection"; each mark has a title and hidden text | component test |
| AC10 | R7 | The panel header shows the same marks and no buttons | component test |
| AC11 | R10, R12 | Only Payload variables are used; box fine in dark theme and narrow window | walk in `apps/dev`, steps 1-6 of Verification |
| AC12 | R1 | No new export in `src/index.ts`; size test passes | `check-types`, lint and the size test |

## Open Questions

1. **Panel header text** *[non-blocking]* - the design says marks come "after the text 'In this collection'", but `PanelHeader.tsx` has no such text today (title, "From X", two icon buttons). Matters because: the implementer must place the box. Recommended: add it in `PanelHeader`, after the heading, with that text as its label.
2. **Retry while a retry is in flight** *[non-blocking]* - the button is busy while the request runs, so a second click is blocked; a second tab is the server's concern. Recommended: no extra client guard.
3. **Marks while the first read loads or fails** *[non-blocking]* - not stated. Recommended: draw no marks until data exists; keep Translate alone.
4. **Unauthorized actor** *[non-blocking]* - covered: the status only lists readable documents, and `retry` is absent without the bulk right.
5. **Empty and boundary states** *[non-blocking]* - zero marks hidden (decided); a retry count capped by the request limit is covered by the "More remain" note.

Restate check: "live document" means a document with at least one pending or running entry; "failed" means the retry count, not failed entries.

Non-functional scan: performance - N/A (one existing query); security - relevant, rights come from the server (status filtered by read, `retry` by bulk right), no client gate added; accessibility - relevant (group role, hidden text, accessible names); i18n - N/A (the plugin's texts are English); observability - N/A.

## Risks

- Changing Cancel labels breaks its existing tests; they change with it.
- Several test doubles implement the repository; each needs `retryCollection`.
- The size limit pushes marks and Retry into their own files.

## Readiness

Unresolved blocking questions: 0. IN requirements without a criterion: 0. Soft spot: the panel header placement.

## Suggested Next Step

Ready for `/sp-task`. Likely vector hint: `ui-state` (a shared query read by three controls), but structure only is enough.

## Progress

- Step 1 — built 2026-12-15 · contract: 2026-12-15-bulk-run-status-strip.step-1.task.md · selector, `useCollectionRuns`, `retryCollection` on the repository and every double, the retry mutation; 9 of 9 criteria met
  For the next step: `useRetryCollectionTranslations` is not in the entity barrel yet (the barrel test refuses a name with no consumer outside the entity); the step that adds the Retry button adds it. `ContractBinding` gained a required `failRun` hook. No independent review ran on step 1; sp-finalize's review is the first.
- Step 2 — built 2026-12-16 · contract: 2026-12-15-bulk-run-status-strip.step-2.task.md · strip, marks, Retry, Cancel as icon button, idle state; 9 of 10 criteria met, AC10 (dark theme, narrow window) not verified
  For the next step: `RunMarks` takes only `CollectionRuns` and is ready for the panel header. Icon-button chrome lives in the new `shared/ui/ReasonedIconButton` (a rule test allows icon-button code only under `shared/ui/`). The `apps/dev` walk (plan Verification 1-6) is still owed and covers AC10.
- Step 3 — built 2026-12-16 · contract: 2026-12-15-bulk-run-status-strip.step-3.task.md · 7 of 8 criteria met; AC8 (dark theme, narrow window walk) not verified
  For the next step: AC8 here and AC10 of step 2 are both closed by one walk of the strip and the panel header in apps/dev (the agent scenarios to write next).
