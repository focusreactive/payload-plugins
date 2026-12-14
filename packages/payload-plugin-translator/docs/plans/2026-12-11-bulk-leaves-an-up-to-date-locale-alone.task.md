## Task — a bulk run leaves an up-to-date locale alone

## Requirements / Task restatement

The bulk drawer says "Only what is behind the original is translated.", and the owner decided on
2026-12-08 that the bulk default translates only locales that are behind. Today a bulk run on a
document whose Français is up to date still queues Français: the list chip reads `fr: queued` and
the document panel lists it as Queued. The scenario `scenarios/bulk-skips-up-to-date.md` must pass.

The purpose of the default bulk run is an update: it translates the leaves that moved in the source
and inserts new source rows. Removing or reordering rows is what Rebuild is for
(`2026-12-02-a-translated-row-knows-its-original.design.md`, R2, R4, R12). A pair with no drifted
leaf therefore has nothing for a bulk run to do, and not queueing it loses nothing.

Out of scope: telling the user that a source row was removed or reordered when no leaf drifted.

### Root cause

Confirmed: `enqueue-translation/handler.ts` `enqueue` makes one task per (document × locale) of the
list body, whatever rule the body carries, so an up-to-date pair is queued and shown as queued.
That is the only defect.

Checked and not a defect: with the `stale` rule, a queued up-to-date Français was not re-translated
on apps/dev (2026-12-11). Its receipt's `translated_at` stayed unchanged and the run delivered
without a provider call, because the run's own selection (`selectLeaves` → `driftedLeaves`) found
nothing owed and the pipeline stops on an empty text map (`TranslationPipeline.ts`, `sent: false`).
The earlier `Up to date just now` on Français came from too short a pause between the two
translations in the walk, not from the run.

## What already exists

- Client: `collectionBatch.ts` `scopeOf` adds the rule `stale` when the collection has staleness on,
  and sends none for Rebuild.
- Run: the `stale` rule is a criterion (`modules/provenance/Provenance.criterion.ts`,
  `driftedLeaves`): the leaves of the source whose fingerprint differs from the receipt's, every
  leaf when there is no readable receipt. A run with nothing owed sends nothing.
- Queueing: `handler.ts` `enqueue` builds the task list in `workFor` from the per-locale scopes and
  never reads a receipt.
- A read that already answers "is this locale behind": `DocumentStaleness.getStaleness`
  (`modules/provenance/DocumentStaleness.service.ts`) reads the document's receipts and the source
  once, and returns for each translated locale the leaves that drifted, by the same
  `driftedAddresses` the criterion calls. The state reads get it through
  `createTranslationRoutes`'s `state.provenance`; the enqueue routes do not receive it yet.
- The document panel decides on the client which locales are behind and sends only those.
- The bulk panel design (2026-12-09, D6) left "which pairs are behind" to the server and shows the
  count as an upper bound.
- Precedent for the drawer's line: `notQueuedLine` in
  `client/widgets/bulk-translation-dashboard/model/queuedDocuments.ts`.
- Verdict: nothing new is built. The skip uses the existing receipt read and the existing drift
  function; the response grows by one field.

## Decisions

- **D1 — the server drops a pair with nothing behind before queueing.** On the list route, when a
  locale's scope carries the `stale` rule and provenance is on, a (document × locale) pair whose
  receipt has a readable fingerprint and no drifted leaf is not queued. The drift function is the
  one the run uses (`driftedAddresses`), so queueing and running cannot disagree; the receipt read
  is `DocumentStaleness.getStaleness`, once per document, not once per pair.
  Lost: leaving the queueing as it is and changing the scenario (an up-to-date locale reads
  `queued` and the drawer's tip is false); deciding on the client (the list read carries no leaf
  drift, so the client cannot tell); using `isRecordStale` as the test (it also reads a removed or
  reordered row as stale, which a bulk run does not act on).
- **D2 — the response names the pairs left alone.** The list answer carries `up_to_date`: one
  `{ collection_id, target_lng }` per pair left alone, the shape of an assignment. The drawer says
  so instead of showing a run that did nothing:
  - every ticked pair left alone: `Nothing is behind the original, so nothing was queued.`
  - some left alone: `<N> up to date — not queued.`, in the shape of `notQueuedLine`.
  Lost: a bare count (the drawer could not tell which documents); folding the pairs into `refused`
  or `busy` (those mean a rights or a live-run refusal, and the drawer words them so).
- **D3 — a pair that cannot be judged is queued.** No receipt (never translated), a receipt with no
  readable fingerprint, a source that cannot be read, or provenance switched off: the pair is
  queued as today, and the run decides. The rule only skips a pair that was translated and has not
  moved. Lost: skipping on doubt (it would hide a translation the run would have made).
- **D4 — Rebuild and a body without the rule queue every pair.** Nothing narrows them, so nothing
  is left alone. Lost: applying the skip to every list request (Rebuild exists to rewrite what has
  not drifted).

## Acceptance Criteria

| # | Criterion | How it is checked | Passes when |
| --- | --- | --- | --- |
| AC1 | A list enqueue with the `stale` rule does not queue a pair with a receipt and no drifted leaf, and queues a behind pair, a never-translated pair and a pair whose receipt has no fingerprint | new server test beside `handler.test.ts` on the list route, with a stubbed `getStaleness`; written and seen red before the change | the test fails on the current handler and passes after |
| AC2 | The list answer names each pair left alone in `up_to_date`, and `queued` counts only the pairs queued | the same test | the same |
| AC3 | When provenance is off, or the receipt read answers nothing for a document, every pair is queued | same file, two cases | exit 0, both cases run |
| AC4 | A list enqueue without the `stale` rule, and a Rebuild, still queue every pair | `handler.test.ts` "fans out one task per (document x target)" narrowed to the no-rule case, plus a Rebuild case beside it | exit 0, both run |
| AC5 | The drawer's line reads the all-left-alone text when nothing was queued and every pair was left alone, `<N> up to date — not queued.` when some were, and nothing when none were | unit test of the line's function beside `queuedDocuments.test.ts` | exit 0, three cases run |
| AC6 | `scenarios/bulk-skips-up-to-date.md` passes | walk in a browser on apps/dev, every Expect line matched, the value seen recorded | all Expect lines matched |
| AC7 | Package tests, types and lint are clean | `bun run test`, `bun run check-types`, `bun run lint` in the package | tests and types exit 0; lint adds no finding in a changed file |

## Pre-flight

- AC1 · AC2 · AC3 · AC5 · change · the test does not exist yet, so it cannot be run; it is written
  and seen red first. Fails by absence; the handler (`workFor` in `handler.ts`) builds a task for
  every pair, so AC1 and AC2 fail on it.
- AC4 · invariant · `bunx vitest run src/server/features/enqueue-translation -t "fans out one task"`
  · 1 passed · passes now. The Rebuild case is new and passes now for the same reason.
- AC6 · change · fails now: on apps/dev Français reads `queued` after the bulk run (the owner's
  reproduction, 2026-12-11). Not re-run in this step.
- AC7 · invariant · `vitest run` on `enqueue-translation` and `bulk-translation-dashboard`: 36 files,
  324 tests passed; `bun run check-types`: no error; `bun run lint`: warnings only, none in the
  files this task touches. Whole-package `bun run test` is not run here and is run in verification.

## Risk notes

Risk: medium. Size: normal. The list enqueue is shared by every bulk caller, the answer grows a
field and the client wire type changes with it, and the change adds a receipt read and a source read
per document at queue time. The list is bounded by `maxDocumentsPerRequest`, so those reads are
bounded too. The reads are best-effort: a failure falls back to queueing (D3), so the change cannot
drop a translation by mistake.

The README already says that with provenance on only what is behind the original is translated; the
change makes the queue agree with it, so no README edit is proposed.

`handler.test.ts` "fans out one task per (document x target)" keeps its outcome: it sends no rule,
so every pair is queued. Its title says "one task per pair" without condition, and is narrowed to
the no-rule case so it no longer reads as the rule for a body that carries `stale`.

## Open questions

- [non-blocking] Does the `<N>` in `<N> up to date — not queued.` count pairs (document × locale) or
  documents? Recommended: pairs, because the skip is per pair and the drawer's header counts pairs
  (`1 article · 3 locales`).
- [non-blocking] Should the skip also apply on the document and global routes? Recommended: no. The
  document panel already sends only the locales that are behind, and the answer of those routes has
  no field for it.
- [non-blocking] Should a document whose every ticked pair was left alone stay selected in the list?
  Recommended: no, leave the selection logic as it is; it removes the documents sent minus the
  refused and busy ones, and a left-alone document is neither wrong nor waiting.

## Decisions by the owner

- 2026-12-11 — decided by the owner: when every ticked pair was left alone the drawer says
  `Nothing is behind the original, so nothing was queued.`; when some were, `<N> up to date — not
  queued.`, in the shape of `notQueuedLine`.
- 2026-12-11 — decided by the owner: the second suspected cause of re-translation is dropped from
  this task. Reproduced on apps/dev with the `stale` rule: the up-to-date locale was queued but not
  re-translated; the earlier `Up to date just now` came from too short a pause between the two
  translations. Queueing is the only defect, and the root cause says so.
- 2026-12-11 — decided by the owner: the default bulk run is an update (behind leaves, new source
  rows); removing or reordering rows stays with Rebuild, as decided in
  `2026-12-02-a-translated-row-knows-its-original.design.md` (R2, R4, R12). Skipping a pair with no
  drifted leaf at queue time therefore loses nothing, since such a run already sends and writes
  nothing.
- 2026-12-11 — decided by the owner: out of scope is telling the user about a source row removal or
  reorder that leaves no leaf drifted.
- 2026-12-11 — approved by the owner: build as written.
