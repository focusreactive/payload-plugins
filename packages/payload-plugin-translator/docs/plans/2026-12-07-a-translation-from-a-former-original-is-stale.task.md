# A translation from a former original is stale

Source: 2026-12-07-a-translation-from-a-former-original-is-stale.source.local.md
Requirements: 2026-12-07-a-translation-from-a-former-original-is-stale.task.md

This file holds the definition (problem, requirements, codebase map) and the implementation
contract built on it (decisions D6 onward, acceptance criteria, pre-flight, risk notes). A contract
written for an earlier direction (a "former original" rule, a refused dismiss) was dropped by the
owner and removed from this file.

## Problem statement

Every translation is made from the project's original, `localization.defaultLocale`, and its
provenance receipt records the locale it was made from. Today a target is judged against the
locale its receipt names, not against the original. When a host changes `defaultLocale`, a target
translated from the former original keeps being compared with the former original: the document
panel and the staleness endpoint read the receipt's `sourceLocale`, and report the target current
for as long as the former original is untouched — however much the new original changes. Accepting
the translation as it stands ("dismiss") re-bases the receipt on the former original again.

The fix is to have one yardstick: a target is always judged against the current original. After a
switch the recorded hashes (of the former original's text) differ from the new original's text, so
those leaves read drifted without any special case; a leaf identical in both locales (a number, a
brand name) reads current, which is true. Nothing asks whether the original changed.

## Decisions

- **D1 A receipt is always judged against the current original, never against the locale it
  names.** Reason: the plugin has one original (D1 of the 2026-11-27 plan); judging by the
  receipt's locale is what keeps a former-original translation reading current. Lost: a dedicated
  rule for "a receipt from a former original" — a condition that exists only for the switch makes
  the switch fragile and adds code; the plain comparison already reads the right answer.
- **D2 Dismiss stays offered and is not refused.** It re-bases the receipt on the current original:
  keeping a translation is a deliberate human act. Lost: refusing it for a former-original receipt
  (a 409 and a hidden menu item) — extra rule, extra wire outcome, for a choice the editor may make.
- **D3 The `stale` rule is not changed.** `Provenance.criterion.ts` already compares the receipt's
  hashes with the run's own source.
- **D4 The "from X — former original" label stays as it is.**
- **D5 Work queued before the switch is left alone.** It translates from the job's source locale;
  its result then reads behind against the new original, without an error.
- This replaces D5 of `2026-11-27-one-original-per-project.task.md` ("the former-original note
  reads the receipt …, no server change").

Implementation decisions:

- **D6 The document panel judges every receipt against the fingerprints of the document it already
  read.** `localeContentOf` takes the original's fingerprints (`original: FieldFingerprints`) in
  place of the per-locale map `sources`; the handler computes them once from `read.document`.
  Removed with it: `sourcesAsTheyStand`, the `SourcesAsTheyStand` type, the
  `everyCoveredLeafUnanswered` branch (the original is never unreadable here — the request already
  answered 404 if it were), and `_lib/readSourceFields.ts` with its barrel line (its only caller
  goes). Lost: keeping the map with a single entry — a lookup keyed by a locale nobody varies, and
  a `null` branch the system no longer produces. Constraint: R1; the handler's `read.document` is
  already the original (`requireReadableDocument` reads `locales.source`).
- **D7 The memo `onceEach` goes; target reads call `fetchDocumentLocale` directly.** It existed so
  a locale read as a receipt's source and as a target row was fetched once (added with the row
  reads). After D6 the only reader is `rowsAsTheyStand`, which reads each configured target once.
  Lost: keeping it — a cache with one reader per key caches nothing. Constraint: R3's "less code"
  decision by the owner; `locales.targets` holds each locale once.
- **D8 The staleness handlers tell the service which locale is the original;
  `getStaleness(collection, id, original, user)` and `dismiss(key, original, user)`.** Both
  handlers call `readLocales(req)`, the project's one answer to "which locale is the original"
  (used by the two state handlers). Lost: the wiring reading `payload.config.localization` into
  `DocumentStalenessIo` — it puts a nullable field into the service (no localization) that the
  service would then have to branch on, and every test building an io would carry it; the handler
  answers that case itself, before the service is built (D10). Constraint: CLAUDE.md "no Payload god types in leaf code" — the
  service stays on its narrow io.
- **D9 `getStaleness` reads the original once per call, before the loop, inside one best-effort
  step; the per-locale map `seen` goes.** If that read throws or answers `null`, the document
  reports no locales; a thrown read is logged, a `null` read (the document is gone or not readable
  by the caller) is not — an access outcome, not an error, and silent today too. The same outcome
  today gives when every receipt shares an unreadable source. No read happens when the document has no receipts. Lost: keeping a
  per-record best-effort around a shared read — one read cannot fail for one locale and succeed
  for another. Constraint: R3.
- **D10 `GET …/stale/…` without localization answers as before, `200 { locales: [] }`, and
  returns before building the service**: after the collection check, `readLocales(req)` answering
  `null` ends the request with the empty list, so no receipt and no document is read and nothing is
  computed — there is no original to judge against. Lost: `400 NO_LOCALIZATION`, as
  `get-document-state` and `get-list-state` answer — it changes an answer a host gets today, which
  R16 forbids. Dismiss keeps its existing
  refusal text for an unknown `target_lng`; it reads the configured locales from `readLocales`
  instead of `Locales.knownCodes`, so a missing localization takes the same branch as today.
- **D11 Dismiss writes the current original's locale with its fingerprints (R15):
  `ProvenanceStore.rebaseSourceFingerprint(key, fingerprint)` becomes
  `rebaseSource(key, { sourceLocale, sourceFingerprint })`.** The two values are always written
  together, so they travel as one object named with the receipt's own field names, and the store
  writes both in its one narrow `update`. Lost: a third positional parameter on the old name — the
  name would then say less than the method does. `ProvenanceStore` is not exported from
  `src/index.ts`, so no implementation outside the package breaks. Conditional on Open question 1.
- **D12 Tests change where they pin the receipt's own locale**, and only there: the
  `get-document-state` handler `describe` "a locale translated from another locale than the
  panel's source", the `localeContent` cases reading `sources`, and the `staleness` /
  `DocumentStaleness` cases that read per receipt locale or call the old rebase name. Each is
  rewritten to the new rule, not deleted, so the case space keeps its size.

Placement: every change stays in the files that hold the behaviour today
(`get-document-state/{handler,localeContent}.ts`, `staleness/*.handler.ts`,
`provenance/{DocumentStaleness.service,Provenance.store}.ts`, `ProvenanceStore.interface.ts`); one
file is deleted (`_lib/readSourceFields.ts`); none is added.

New surface: none. Shape check fired on D8 (two exported methods gain a parameter) and D11 (two
values always set together; an exported port method changes). For D8, method parameter vs. io
field: parameter — states admitted 1 (a `LocaleCode`), produced 1, two callers (both handlers);
io field — states admitted 2 (`LocaleCode | null`), produced 2, but `null` forces a branch in the
service; neither breaks an outside implementor. For D11, `{ sourceLocale, sourceFingerprint }`
vs. a third positional parameter: same edit count (one implementation, the test fakes), the object
names the pair and cannot swap two strings-and-maps by position; no outside implementor.

Written contract: none beyond the signatures — `original` is a configured locale code, which the
handlers guarantee.

Escalate: no — two server modules change behind existing seams; no new seam, dependency or data
model (`sourceLocale` is an existing field of the receipt).

## Requirements

- R1 (in) The document panel's state (`get-document-state`) judges every tracked target against the
  current original — the document the handler already read — and never reads a receipt's own
  locale to judge it.
- R2 (out) The list state (`get-list-state`) needs no change: it judges no drift — a cell is `empty`
  or `filled` with `translatedAt` (`ListTranslationState.ts`, "Drift is not shown per row in 1.0").
- R3 (in) The staleness endpoint (`GET …/stale/…`, `DocumentStaleness.getStaleness`) judges every
  receipt against the current original, read once per document; the per-locale cache of source
  fingerprints goes. `source_lng` in its answer still names the receipt's locale.
- R4 (out) Refusing dismiss for a receipt from a former original (no 409).
- R5 (out) Hiding the dismiss action on such a row: the panel keeps offering it.
- R6 (in) The "from X — former original" label (`formerOriginal.ts`) stays unchanged.
- R7 (out) Queued or running jobs enqueued before the switch are not cancelled, re-targeted or
  rewritten.
- R8 (in) D5 of `2026-11-27-one-original-per-project.task.md` is struck through (kept, not deleted)
  with the new reason — a target is judged always against the current original, no special case for
  a switch — and a pointer to this file.
- R9 (in) A README paragraph is proposed to the owner (not edited into `README.md`): auto-translate
  overwrites the former original's hand-written text when the former original stays in an
  auto-translate collection's `targets`, plus one sentence that translations made from the former
  original read out of date after the switch.
- R10 (in) Verification includes a scenario in `apps/dev` on `Pages` (no auto-translate): translate
  into `fr` → set `defaultLocale: "de"` → restart → edit `de` → the `fr` row reads behind, and no
  error appears in the panel or the server log.
- R11 (out) Any change to the `stale` rule (`Provenance.criterion.ts`).
- R12 (in) Dismiss re-bases the receipt on the current original, not on the locale the receipt
  names.
- R13 (in) A receipt naming a locale that is no longer configured at all causes no error in the
  document panel, the staleness endpoint or dismiss — nothing reads that locale; pinned by a test.
- R14 (out) A new domain rule, verdict kind, wire field or error for "a receipt from a former
  original".
- R15 (in) [inferred] Dismiss also records the current original as the receipt's source locale — rests on: `rebaseSourceFingerprint` writes only `sourceFingerprint` (`Provenance.store.ts:153`), so after R12 the receipt would carry the new original's hashes under the former original's name, the row would read current with the "former original" label beside it, and `source_lng` would name a locale the hashes were not taken from. See Open question 1.
- R16 (in) Current behaviour does not change: everything that works today for a target translated
  from the current original, and every route's answer for a host that has not switched
  `defaultLocale`, stays exactly as it was. The one intended difference is R1/R3/R12 (a receipt is
  judged against the current original), with its accepted consequence that a 0.x receipt made from
  a non-default source reads drifted. Without localization, `GET …/stale/…` answers `200` with an
  empty `locales` list and reads and computes nothing.

### Non-functional scan

- Performance — relevant, positive: the panel stops reading a locale per receipt source; the
  staleness endpoint reads one locale per document instead of one per distinct receipt source.
- Security / access control — relevant, unchanged: dismiss keeps its order validation → collection
  → locale → `mayInitiate` → write; the original is read with the caller's `user` as today.
- Accessibility — N/A: no UI change.
- i18n / localization — relevant: the subject; no new user-facing text.
- Observability — N/A: no new log line; existing best-effort logging in `getStaleness` stays.

## Codebase map

Package root: `packages/payload-plugin-translator/`.

Server — document panel:
- `src/server/features/get-document-state/handler.ts:128-155` — `sourcesAsTheyStand` builds a map
  locale → fingerprints from every receipt's `sourceLocale` (reads via `readSourceFields`); called
  at `:183`. The original's fingerprints are already computed there from `read.document`.
- `src/server/features/get-document-state/localeContent.ts:35` — `sources.get(receipt.sourceLocale)`
  then `leafVerdicts(receipt.sourceFingerprint ?? {}, sourceNow)`; `everyCoveredLeafUnanswered` is
  the branch for an unreadable source, which cannot arise once the source is the document itself.
- `src/server/features/_lib/readSourceFields.ts` and its barrel entry (`_lib/index.ts:8`) — only
  caller is `sourcesAsTheyStand`.

Server — staleness endpoint and dismiss:
- `src/server/modules/provenance/DocumentStaleness.service.ts` — `getStaleness` reads and caches per
  `record.sourceLocale`; `dismiss` re-bases on `record.sourceLocale`. The service does not know the
  current original; it is built in `Provenance.wiring.ts:101` from `payload`
  (`payload.config.localization.defaultLocale` is reachable there).
- `src/server/features/staleness/getDocumentStaleness.handler.ts`,
  `dismissStaleness.handler.ts` — call the service; `readLocales`
  (`src/server/features/_lib/readLocales.ts`) answers which locale is the original.
- `src/server/features/staleness/model.ts:35` — `source_lng: locale.sourceLocale` on the wire.
- `src/core/domain/provenance/ProvenanceStore.interface.ts:111`,
  `src/server/modules/provenance/Provenance.store.ts:153` — `rebaseSourceFingerprint` writes only
  `sourceFingerprint` (relevant to R15).

Domain (unchanged): `src/core/domain/provenance/leafVerdicts.ts`, `staleness.ts`
(`isRecordStale`, `driftedAddresses`) — already compare a recorded fingerprint with any current one.

Unchanged by decision: `src/server/modules/provenance/Provenance.criterion.ts` (`stale` rule),
`src/server/features/get-list-state/`, `src/client/entities/translation/model/formerOriginal.ts`,
`src/client/widgets/translate-document/ui/LocaleRowView.tsx:73`, the dismiss menu item in
`src/client/features/locale-actions/ui/RowControls.tsx`.

Tests that pin today's behaviour and will flip:
- `src/server/features/get-document-state/__tests__/handler.test.ts` — `describe` "a locale
  translated from another locale than the panel's source" (stands against its own locale, reads
  each source locale once, owes every leaf when its source cannot be read).
- `src/server/features/get-document-state/__tests__/localeContent.test.ts` — "judges a locale
  against the source its own record names".
- `src/server/features/staleness/__tests__/staleness.test.ts`,
  `src/server/modules/provenance/__tests__/DocumentStaleness.service.test.ts` — cases reading a
  receipt's own locale.

apps/dev:
- `apps/dev/src/payload.config.ts:73` — `defaultLocale: "en"`; `Pages` has no auto-translate.

Prior art: `2026-11-27-one-original-per-project.task.md` (D5, risk notes). An earlier version of this
file proposed a "former original" rule and a refused dismiss; the owner rejected it. No attempt in
`git log`.

## What already exists

Nothing new is built, so no search of the platform or libraries. In the project: `leafVerdicts`,
`isRecordStale` and `driftedAddresses` compare a recorded fingerprint with any current one and do
not read `sourceLocale` (`core/domain/provenance/{leafVerdicts,staleness}.ts`); `readLocales`
answers which locale is the original; `requireReadableDocument` has already read the original in
the document panel. Verdict: the change is a removal of the per-locale source reads plus passing
the original to the staleness service.

## External dependencies

None. Payload's `localization.defaultLocale` is already read through `readLocales`.

## Acceptance Criteria

Base for every `git diff` below: `64aeac024` (the branch point from `major/translator`). Commands
run from `packages/payload-plugin-translator/` unless they name another directory.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | Given a receipt from `en`, the original `de`, and the `de` text of one leaf differing from what `en` held: that leaf reads `drifted`, a leaf whose text is identical in both reads `current`, and the panel never reads `en` | `bunx vitest run src/server/features/get-document-state -t "current original"` | the cases run and pass |
| AC2 | R1, R3, R16 | A receipt from the current original is judged leaf by leaf as before: fresh reads `current`, an edited leaf `drifted`, an unanswered leaf `unanswered` | `bunx vitest run src/server/features/get-document-state src/server/features/staleness src/server/modules/provenance` | exit 0; the pre-existing cases for a receipt from the original still run |
| AC3 | R3 | `getStaleness` with receipts from `en` and `de`, original `de`: reads the document once, in `de` only; the `en` receipt reports `is_stale: true`, the differing leaves in `changed_leaves`, and `source_lng: "en"`; a document with no receipts reads nothing | `bunx vitest run src/server/modules/provenance/__tests__/DocumentStaleness.service.test.ts src/server/features/staleness -t "current original"` | the cases run and pass |
| AC4 | R4, R5, R12, R15 | Dismiss of a receipt from `en` with original `de` answers `200`, reads only `de`, and writes `de`'s fingerprints with `sourceLocale: "de"` (the locale part only if Open question 1 is answered yes); the dismiss menu item is unchanged | `bunx vitest run src/server/modules/provenance src/server/features/staleness -t "dismiss"` · `git diff --stat 64aeac024 -- src/client/features/locale-actions` prints nothing | the cases run and pass; the diff is empty |
| AC5 | R13 | A receipt naming `xx`, absent from `localization.locales`: the document state, `GET …/stale/…` and dismiss answer without an error and never read `xx` | `bunx vitest run src/server -t "no longer configured"` | three cases run (one per entry point) and pass |
| AC6 | R2, R6, R7, R11 | The `stale` rule, the list state, the label, the client and the task runner are untouched, and the label tests stay green | `git diff --stat 64aeac024 -- src/server/modules/provenance/Provenance.criterion.ts src/server/features/get-list-state src/client src/server/modules/task-runner src/server/modules/translation-run` · `bunx vitest run src/client -t "former original"` | the diff prints nothing; the label cases pass |
| AC7 | R8 | D5 of the 2026-11-27 plan is struck through, kept, followed by the new reason and a pointer to this file | `grep -n "2026-12-07-a-translation-from-a-former-original-is-stale" docs/plans/2026-11-27-one-original-per-project.task.md` · `grep -n "~~" docs/plans/2026-11-27-one-original-per-project.task.md` | both print a line in the D5 entry |
| AC8 | R9 | The proposed README paragraph is in this file; `README.md` is unchanged | `grep -n "## README text proposed to the owner" docs/plans/2026-12-07-a-translation-from-a-former-original-is-stale.task.md` · `git diff --stat 64aeac024 -- README.md` | the heading is found; the diff prints nothing |
| AC9 | R10 | In `apps/dev`, on `Pages`: translate a page into `fr` with `defaultLocale: "en"` → set `defaultLocale: "de"` → restart → edit the page in `de` → the `fr` row in the document panel reads behind (drifted leaves shown), "Keep the current translation" stays offered, and no error appears in the panel or the server log | manual run of the dev app (`bunx turbo run dev --filter=dev`, built plugin `dist/`), observed in the browser and the server output, recorded in the pull request | the row reads behind, no error line |
| AC10 | R14 | No new verdict kind, wire field, error or server rule for "a receipt from a former original" | `git diff --stat 64aeac024 -- src/types/wire` · `git diff 64aeac024 -- src/server src/core ':!**/__tests__/**' \| grep -ciE "^\+.*former.?original"` | the diff prints nothing; the count is 0 (test titles under `__tests__` may name the scenario; only non-test code is counted) |
| AC11 | — | Type-check, lint, the whole unit suite and the declaration build pass; the change removes more source lines than it adds | `bun run check-types` · `bunx oxlint .` · `bunx vitest run` · `bun run build` · `git diff --numstat 64aeac024 -- src ':!src/**/__tests__/**'` | every command exits 0 with 0 lint errors; deletions exceed additions in the numstat sum |
| AC12 | R16 | `GET …/stale/…` on a host with `localization: false` and a store holding a receipt answers `200` with `{ locales: [] }`, never calls `stalenessFactory`, the store's `findByDocument` or `payload.findByID`, and logs nothing; the handler holds no `NO_LOCALIZATION` | `bunx vitest run src/server/features/staleness -t "without localization answers as before"` · `grep -c "NO_LOCALIZATION" src/server/features/staleness/getDocumentStaleness.handler.ts` | the case runs and passes; the count is 0 |
| AC13 | R16 | The route-level suites of `64aeac024` — `staleness/__tests__/staleness.test.ts` (`GET …/stale/…`, dismiss) and `get-document-state/__tests__/handler.test.ts` (document panel) — run unchanged against this tree, and every case whose receipts name the current original passes | copy each file from `git show 64aeac024:<path>` beside its current version as `asBefore.tmp.test.ts`, `bunx vitest run asBefore.tmp`, delete both copies; the failing case names are recorded in the review log | every failing case is one D12 names: in `handler.test.ts` the `describe` "a locale translated from another locale than the panel's source"; in `staleness.test.ts` "skips only the locale whose source fetch fails, keeping the rest" (a receipt from `fr`) and the two dismiss cases that spy on the old name `rebaseSourceFingerprint`; every other case passes |

Negative paths: AC5 (a receipt from a removed locale), D9 (an unreadable original in
`getStaleness`), AC12 (staleness without localization).

## Pre-flight

Run on the untouched tree after `bun install` at the worktree root, 2026-12-07.

- AC1 · the named cases do not exist yet; the behaviour they replace is pinned by the existing case
  "does not drift when only the panel's source changed" (`get-document-state/__tests__/handler.test.ts`),
  which passes now · change — fails now as required.
- AC2 · `bunx vitest run src/server/features/get-document-state src/server/features/staleness src/server/modules/provenance`
  → 22 files, 171 tests passed · invariant — passes now.
- AC3 · no case named "current original"; the existing case "fetches the source once for multiple
  target locales sharing a source" passes now, reading each receipt's own locale · change — fails
  now as required.
- AC4 · the existing case "re-bases the receipt on the source as it stands" passes now and reads
  `record.sourceLocale`; the `locale-actions` diff is empty · change for the dismiss part (fails
  now), invariant for the menu item (passes now).
- AC5 · no case named "no longer configured"; today the panel reads `xx` and logs a warning, the
  endpoint drops the locale · change — fails now as required.
- AC6 · the diff over the listed paths prints nothing; `bunx vitest run src/client -t "former original"`
  → 2 files, 14 tests passed · invariant — passes now.
- AC7 · both `grep -c` → 0 · change — fails now as required.
- AC8 · the heading is found at the README section of this file; the `README.md` diff is empty ·
  invariant — passes now (the paragraph was written with the definition).
- AC9 · not run before implementation: it needs the dev app and a browser · not-verified; it must
  be run, not reasoned about, before the criterion is marked.
- AC10 · the wire diff prints nothing; the added-line count is 0 · invariant — passes now. Re-run
  2026-12-07 against the built tree with the scoped command: 0 (the unscoped count is 6, all test
  titles under `__tests__`).
- AC11 · `bun run check-types` exit 0 · `bunx oxlint .` 0 errors, 189 warnings · `bunx vitest run`
  311 files, 3833 passed, 16 skipped · `bun run build` exit 0 (rebuilds `dist/`) · the numstat is
  empty, so "deletions exceed additions" fails now · invariant for the four commands, change for
  the line count.
- AC12 · added 2026-12-07 after the build. At `64aeac024` the handler answered `200 { locales: [] }`
  for this host only through the service (a host without localization has no receipts), so the
  answer is an invariant and "reads nothing" a change. On the built tree `-t "without localization
  answers as before"` matches no case and the handler returns `400 NO_LOCALIZATION` (case "refuses
  a host with no localization" passes, expecting 400); the `NO_LOCALIZATION` count is 1 · change —
  fails now as required.
- AC13 · added 2026-12-07 after the build. At `64aeac024` both files pass as they stand (part of the
  3833 passing at pre-flight) · invariant — passes at the base by construction. Against the built
  tree not run in this contract run (it needs two temporary test files in `src/`); both files import
  only names that still exist (`storeDouble`, `fingerprintsOf`, `translationLanguages`, the two
  staleness handlers, `GetDocumentStateHandler`), so the check can run as declared.

## README text proposed to the owner

To follow the auto-translate paragraph (README ~line 177):

> After `localization.defaultLocale` changes, translations made from the former default read out of
> date against the new one. If the former default is still listed in an auto-translate collection's
> `targets`, the next save of the new default translates into it and overwrites the text written
> there by hand; remove it from `targets` first if that text must survive.

## Risk notes

Risk: high. The change touches shared server code read by two endpoints and the admin panel, flips
existing tests, and changes what hosts that already switched `defaultLocale` see. It changes no
stored data shape. So: every behaviour change gets a failing test first, the regression sweep
covers every caller of `getStaleness`, `dismiss`, `localeContentOf` and the store's rebase, and the
change gets review from three angles.

- Behaviour change for hosts that already switched `defaultLocale`: rows that read current will read
  behind on upgrade. Intended; ships on the 1.0 line (`major/translator`).
- A leaf whose text is identical in the former and the new original reads current and is skipped by
  "Update" — consistent between panel and `stale` rule, and true.
- A partial run from a former-original row writes a receipt naming the new original while keeping
  the former original's hashes for unpicked leaves; those read drifted unless identical. No error.
- `getStaleness` now drops every locale of a document when the one read of the original fails
  (D9); before, a failure dropped only the locales sharing that source. With one original the two
  are the same set.
- `GET …/stale/…` without localization keeps its `200 { locales: [] }` (D10, AC12).
- A 0.x receipt translated into the current original from another locale is judged against the
  original itself and `GET …/stale/…` lists that locale as stale. The panel never shows it
  (`locales.targets` excludes the original) and nothing in the admin reads that endpoint. Left as
  is: skipping it would be a rule about a switch, which D1 excludes.
- Hosts that never switched `defaultLocale`: every receipt names the original, so D9's "one read
  for the document" and D11's written locale give the same answers as before (AC13).
- `apps/dev` scenario must use `Pages`, or auto-translate rewrites the target on the save of the new
  original and the row reads current. The plugin `dist/` must be rebuilt before the scenario.
- Files stay within the size ceilings of `src/__tests__/a-file-stays-small-enough-to-read.test.ts`.
- Worktree environment: an earlier baseline here failed type-check and build from `zod` 4 resolved
  out of the main checkout's `node_modules`; `bun install` at the worktree root fixed it, and the
  pre-flight above was taken after it.

## Open questions

No blocking question. Questions 2–4, raised by the build, were answered by the owner on
2026-12-07 and are folded into AC10, the risk notes and D9 (see Decisions by the owner); questions 1
and 2 stay open and the build follows their recommended answers.

1. **Dismiss records the current original's locale (R15, D11)** *[non-blocking]* — recommended:
   yes; the re-base writes the current original as `sourceLocale` together with its fingerprints, so
   the receipt says what its hashes were taken from, `source_lng` stops naming a locale the hashes
   were not taken from, and the "former original" label leaves the row the editor chose to keep.
   Cost: it changes the store port and its Payload implementation — outside the two places the
   owner named — by one field in the existing narrow update. If answered no: D11 is dropped, AC4
   loses its locale part, and a kept translation shows "from en — former original" on a row that
   reads current.

2. **AC13 has one failing case D12 does not name** *[non-blocking]* — run against this tree,
   the base `staleness.test.ts` fails "reports is_stale=false when the source is unchanged
   (write-path recompute match)" besides the D12 cases. Its fixture host declares
   `localization: { locales: ["en", "de"] }` with no `defaultLocale`, which Payload's
   `BaseLocalizationConfig` requires (`defaultLocale: string`), so the current original is
   `undefined` and the read asks for `locale: undefined`; with `defaultLocale: "en"` added to
   that fixture the case passes and only D12's cases fail. No real host reaches it.
   Recommended: accept AC13 as met with this case recorded as a fixture artifact; no code
   change (a branch for a config Payload refuses is speculative). If answered no: name the
   case in AC13's list, or decide what a host without `defaultLocale` should get.

Answered by the contract's decisions (no owner input needed): an unreadable original — D6 (cannot
arise in the panel), D9 (`getStaleness` logs and reports no locales), dismiss keeps its silent
no-op; staleness without localization — D10; where the service learns the original — D8. The
staleness handlers change only to hand the service the original (D8, D10); the owner's "only
`get-document-state` and `DocumentStaleness` change" is read as the places whose judgement
changes.

Coverage scan: failure states (D9, D10), empty/zero (a receipt with a null fingerprint reads all
`unrecorded`, still owed, unchanged; a document with no receipts reads nothing), boundaries (N/A),
permissions (unchanged: dismiss keeps validation → collection → locale → `mayInitiate` → write),
concurrency (a dismiss racing a run that rewrites the receipt: the rebase stays one narrow update,
last writer wins as today), migration (R7, removed locale R13).

Restated terms: "the current original" = `localization.defaultLocale` at request time; "former
original" = a receipt's `sourceLocale` that is not the current original — named only by the client
label, never by a server rule; "dismiss" = `POST …/stale/dismiss`.

## Readiness

- Unresolved `[blocking]` questions: 0.
- IN requirements without an acceptance criterion: 0.

Next: the owner's answer to Open question 2 (AC13's fixture case); D10 (AC12) is built.

## Decisions by the owner

- 2026-12-07 — decided by the owner: no code anywhere asks whether the original changed; a target is
  judged always against the current original, so the plugin works without errors after a switch by
  default.
- 2026-12-07 — decided by the owner: only `get-document-state` and `DocumentStaleness` change; the
  per-locale source cache goes; less code is expected.
- 2026-12-07 — decided by the owner: dismiss is not refused and stays offered; it re-bases on the
  current original, a deliberate human act.
- 2026-12-07 — decided by the owner: no change to the `stale` rule or to the "former original"
  label.
- 2026-12-07 — decided by the owner: jobs queued before the switch are not touched.
- 2026-12-07 — decided by the owner: a receipt naming a locale removed from the config causes no
  error, pinned by a test.
- 2026-12-07 — decided by the owner: D5 of the 2026-11-27 plan is struck with the new reason; the
  README proposal keeps only the auto-translate overwrite warning and one sentence about
  out-of-date translations.
- 2026-12-07 — decided by the owner: verification on `Pages` in `apps/dev`: the `fr` row reads
  behind after the switch, no errors.
- 2026-12-07 — approval withdrawn 2026-12-07: the owner added "current behaviour must not change" after the build; the staleness route without localization must answer as before.
- 2026-12-07 — decided by the owner: current behaviour must not change (R16) — everything that
  works today for a target translated from the current original, and every route's answer for a
  host that has not switched its default locale, stays as it was; the only intended difference is
  judging a receipt against the current original, with 0.x receipts from a non-default source
  reading drifted.
- 2026-12-07 — decided by the owner: D10 reversed — without localization `GET …/stale/…` answers
  `200` with an empty `locales` list and reads and computes nothing (AC12); route answers for
  current-original receipts are pinned unchanged (AC13).
- 2026-12-07 — decided by the owner: AC10 counts non-test code only (`__tests__` excluded).
- 2026-12-07 — decided by the owner: the build's open questions take their recommended answers —
  the staleness endpoint may list the original when a 0.x receipt targets it (no skip rule); a
  `null` read of the original in `getStaleness` stays silent, only a thrown read is logged.
- 2026-12-07 — approved by the owner: build as written.
