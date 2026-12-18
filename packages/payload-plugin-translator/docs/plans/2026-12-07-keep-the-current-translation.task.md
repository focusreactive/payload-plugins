## Task — "Keep the current translation" keeps only what a run translated

Source: 2026-12-07-keep-the-current-translation.source.local.md

Evidence: findings A6 and A7 in `2026-12-07-the-admin-ui-holds-under-stress.task.md`.

Requirements: 2026-12-07-keep-the-current-translation.task.md

### Problem Statement

A translated locale whose source moved shows as behind, with each field tagged Changed, Empty or
New. Its arrow menu offers "Hide until the source changes", which re-bases the whole receipt on the
source as it stands now. That re-base also covers fields that came back empty and fields no run
ever translated, so those fields stop being flagged, and Update and "Only what is behind the
source" skip them from then on, although nothing was ever translated into them. The command also
does nothing, and the endpoint still reports success, when the source cannot be read. And with the
field tree open and the translate right denied, the menu holding the item is not rendered at all.
The item becomes "Keep the current translation". It accepts the translation that exists, which
means the Changed fields, and leaves every field without a translation flagged. It fails visibly
when it cannot do its job, and it can be reached whatever the translate right says.

### Requirements

- R1 (in) The locale's menu item reads "Keep the current translation" in place of "Hide until the source changes", everywhere it is rendered: the closed row and the footer under an open tree.
- R2 (in) Keeping does not re-base a field that came back empty: its record stays "unanswered", so it is still tagged Empty and a locale that has one is still behind after the command.
- R3 (in) [inferred] A field tagged New (no record in the receipt) is handled like an Empty one: keeping leaves it without a record, so it stays tagged New — rests on: the receipt records nothing for such a field because no run translated it (`core/domain/provenance/leafVerdicts.ts:29-31`, `SourceFingerprint.ts:17-20`), and the recorder's own rule is that a leaf no run translated is never re-based on the current hash (`ProvenanceRecorder.service.ts:22-23`); see "New under keep" below.
- R4 (in) When the source cannot be read, keeping reaches the caller as an error: nothing is written, the endpoint answers with a failure status and a message a person can read, and the row shows that message.
- R5 (in) The item stays reachable when the field tree is open and the translate right is denied while the staleness right is granted.
- R6 (in) The README passages that describe dismissing the flag (around lines 102 and 308) describe the renamed action and that fields without a translation stay flagged; the text is proposed for the owner's review.
- R7 (in) [inferred] Keeping drops from the receipt any field the source no longer has — rests on: `isRecordStale` compares the number of recorded and current fields (`core/domain/provenance/staleness.ts:12-18`), so a kept record for a removed field would leave the locale behind with no tag to explain why; today's full re-base drops such fields too.
- R8 (out) [inferred] Rewording the hint of "Only what is behind the source" (finding A9) — rests on: A9 is a separate finding of the audit, not named in this task.
- R9 (out) [inferred] Any change to how a translation run writes the receipt (`ProvenanceRecorder.service.ts`) — rests on: the task changes only the keep command; the recorder already keeps unanswered records as they are.
- R10 (out) The other findings of the audit, and tasks 2 to 4 of the owner's order.

### New under keep — the decision and why

New behaves like Empty, not like Changed.

- A Changed field has a translation made from an earlier source. Keeping says that translation still
  holds, and re-basing its record on the current source is exactly that statement.
- An Empty field has no translation: the run sent it and nothing came back.
- A New field has no record because no run translated it. Either it was added to the source after
  the translation, or the source field was empty then (the tag's own explanation,
  `DriftTag.tsx:15`). In neither case did a run produce anything for it.
- "Keep the current translation" can only keep a translation that exists. Re-basing a New field
  would mark it current although no run translated it, which is the case the recorder's rule
  forbids (`ProvenanceRecorder.service.ts:22-23`).
- The domain already counts both tags as owed work: `isOwed` is true for every verdict except
  `current` (`leafVerdicts.ts:21`), so the stale rule picks both up again.
- The server does not read the target locale when keeping, so it cannot tell a New field a person
  filled by hand from an empty one. Leaving the field flagged is the side that loses nothing: the
  person can still translate it or leave it as it is.

### Codebase map

All paths are under `packages/payload-plugin-translator/src/`.

Server

- `server/modules/provenance/DocumentStaleness.service.ts` — `dismiss` (lines 101-124) reads the
  receipt, computes the source's current per-field hashes through `sourceAsItStands`, and writes them
  whole with `store.rebaseSourceFingerprint`. It returns silently when there is no receipt (line 113)
  and when `sourceAsItStands` returns `null` (line 121). Its doc (lines 104-106) says the
  "unanswered" record is deliberately re-based; that sentence goes. `sourceAsItStands` returns `null`
  in two cases: the reader returned nothing (refused or absent, `Provenance.shapes.ts:28-31`), or the
  collection is not translated here (`core/domain/content-projection/sourceFingerprinter.ts:10-21`).
  `getStaleness` uses the same helper on a best-effort basis and must keep doing so.
- `core/domain/provenance/leafVerdicts.ts` — the four verdicts: `current`, `drifted` (Changed),
  `unanswered` (Empty), `unrecorded` (New). `verdictOf` is the per-field reading the new
  re-base follows.
- `core/domain/provenance/SourceFingerprint.ts` — `UNANSWERED`, `RecordedFingerprints`.
- `core/domain/provenance/staleness.ts` — `isRecordStale` (the whole-locale reading used by
  `getStaleness`), `driftedAddresses`.
- `core/domain/provenance/ProvenanceStore.interface.ts:111` and `server/modules/provenance/Provenance.store.ts:153-166`
  — `rebaseSourceFingerprint(key, map)` writes the map it is given; it needs no change, it is simply
  given a different map.
- `server/modules/provenance/ProvenanceRecorder.service.ts:22-32` — `claimToRecord`, the existing
  rule for which records a run may re-base; a reference for the same rule, not a place to change.
- `server/features/staleness/dismissStaleness.handler.ts` — calls `dismiss` and answers
  `success` (line 54). The route wraps it in `withErrorHandler`
  (`server/features/staleness/route.ts:47`), which turns a thrown Payload `APIError` into its status
  and message (`server/shared/http/withErrorHandler.ts:25-27`) and any other error into a 500 with a
  generic client message.
- `server/features/get-document-state/localeContent.ts:41` — the admin's verdicts come from
  `leafVerdicts(receipt.sourceFingerprint ?? {}, sourceNow)`: a receipt with no per-field map reads as
  every field New.

Client

- `client/features/locale-actions/ui/menuItems.ts:25-27` — the label and its condition
  (`abilities.staleness && row.kind === "behind"`).
- `client/features/locale-actions/ui/useLocaleCommands.ts:27` — the `hide` command; its name goes
  with the label.
- `client/entities/translation/mutations/useDismissStaleness.ts:14` — doc line "Hides the
  out-of-date notice … until the source changes again", to follow the new meaning.
- `client/features/locale-actions/ui/LocaleActions.tsx:47` — row controls are not rendered while the
  tree is open; the error line (line 56) is rendered either way, so a failed keep shows in both
  states.
- `client/features/locale-actions/ui/RowControls.tsx:74-84` — closed row: with translate denied the
  items sit in a "more" menu, so the closed row is already reachable.
- `client/widgets/translate-document/ui/useTreeMenu.tsx` and `LocaleRowView.tsx:51-62` — build the
  same items for the open tree and pass them to `TranslateFields` as `menu`.
- `client/features/translate-fields/ui/PickFields.tsx:46` and `WholeDocument.tsx:35` — the footer
  action, and with it the menu, is rendered only under `abilities.translate` (finding A7). A behind
  locale always opens in pick mode (`entities/translation/model/localeRow.ts`, `treeModeOf`).
- `client/entities/translation/model/localeRow.ts` — a `behind` row carries `drift` counts
  (`changed`, `empty`, `added`), which is what an item condition can read.

Tests that pin today's behaviour and must change

- `server/modules/provenance/__tests__/dismissalWritesTheReceipt.test.ts` — "claims a leaf the
  receipt never answered" (line 121, reverses under R2), "writes nothing when the source is not
  readable by this caller" (line 148, becomes a rejection under R4), "writes nothing, and does not
  throw, for a collection this plugin does not translate" (line 156, see Q3), "upgrades a receipt
  nothing could be read from" (line 131, see Q1).
- `server/modules/provenance/__tests__/DocumentStaleness.service.test.ts`,
  `server/features/staleness/__tests__/staleness.test.ts` and
  `server/features/staleness/__tests__/dismissStaleness.access.test.ts` — exercise `dismiss`.
- `client/features/locale-actions/ui/__tests__/menuItems.test.ts:31` and
  `client/widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx` — carry the old label.

README

- `README.md:102` ("can be refreshed or dismissed") and `README.md:308` ("an editor can refresh it
  or dismiss the flag").

Prior art

- `2026-12-07-the-admin-ui-holds-under-stress.task.md` — findings A6 and A7 and the owner's earlier
  decision (Q3) that only changed fields are re-based.
- `2026-11-13-document-panel.task.md` and `2026-12-06-a-rebuild-sits-beside-translate.task.md` name
  the old label; history, not to edit.
- No earlier attempt at this change in `git log`.

### External dependencies

None.

### Non-functional scan

- Performance — N/A: one receipt read and one write, as today.
- Security / access control — relevant: the route's "dismiss-staleness" gate and the
  `mayInitiate` check in the handler stay as they are; making the item reachable under an open tree
  must still hide it when the staleness right is denied.
- Accessibility — relevant: the item stays a named menu entry in a menu with an accessible label,
  open tree or closed row.
- i18n — N/A: the admin strings of this plugin are English only.
- Observability — relevant: R4 turns a silent no-op reported as success into a visible failure.

### What already exists

- Platform: nothing needed.
- Installed: nothing needed; the client's request layer (`client/shared/api/createRequest.ts`)
  already turns a non-2xx answer with a `message` into an `ApiRequestError` carrying that message,
  and `ErrorLine` already shows it under the row.
- Project:
  - `leafVerdicts` (`core/domain/provenance/leafVerdicts.ts`) already reads each field as current,
    Changed, Empty or New; the keep rule is a mapping over its answer, not a new reading.
  - `claimToRecord` (`ProvenanceRecorder.service.ts:22-32`) is the precedent for "a field no run
    translated is never re-based".
  - `isRecordStale` (`core/domain/provenance/staleness.ts:20-26`) already handles a receipt with no
    per-field map inside the domain; the keep rule takes the same input.
  - `ServerResponse.notFound` with `NOT_FOUND` (`server/shared/http/readRefusals.ts`) is how a
    handler answers a document this caller cannot read (`requireReadableDocument.ts:26`,
    `translate-field/handler.ts:80`).
  - The closed row's "more" menu (`RowControls.tsx:77-83`) is the precedent for showing the
    locale's items without a translate button.
- Verdict: nothing new is built beyond one domain function and one outcome type; everything else is
  an edit to an existing file.

### Decisions

1. **The keep rule is one domain function, `keptFingerprint(recorded, current)`, in
   `core/domain/provenance/staleness.ts`**, exported through the provenance barrel. For every field
   the source has now it maps `leafVerdicts`: `current` and `drifted` record the current hash,
   `unanswered` stays `UNANSWERED`, `unrecorded` gets no record; a field the source no longer has
   is not carried over (R2, R3, R7). With `recorded === null` (no per-field map) it returns the
   current hashes whole (Q1).
   Rejected: computing the map inside `DocumentStaleness.dismiss` — the service would own a domain
   rule, and the risk notes require the rule for which records a keep may move to sit in the
   domain; a new file in `core/domain/provenance/` — one function, and `staleness.ts` already holds
   `isRecordStale`, the reading this rule must satisfy (after a keep, the locale is stale exactly
   when an Empty or New field is left); reusing `claimToRecord` — it answers a run's question
   (sent, answered, half-answered) from outcomes a keep does not have.
   Shape check (new exported function with a nullable parameter): `RecordedFingerprints | null`
   mirrors the column as `ProvenanceReceipt.sourceFingerprint` already types it, so it admits the
   two states the store produces and no others; the alternative, a non-null parameter with the
   service branching on `null`, puts the Q1 rule in the server. Second caller of the nullable
   input: `isRecordStale`. No implementor outside the package: the function is internal.
2. **`dismiss` returns an outcome, `"kept" | "source-unavailable"`, instead of `void`**, and the
   handler answers `"source-unavailable"` with `ServerResponse.notFound(NOT_FOUND)` (404,
   "No such document"); nothing is written in that case (R4). Any `null` from the source reading
   — refused, absent, or a collection not translated here — is `"source-unavailable"` (Q3). A
   locale with no receipt still writes nothing and answers `"kept"` (Q5).
   Rejected: throwing a Payload `APIError` from the service — `withErrorHandler`'s contract states
   this package throws none, so its message and status are trusted as Payload's; throwing a plain
   `Error` — it reaches the person as a generic 500 sentence; a boolean — it does not say which
   failure it is.
   Shape check (an exported method's result changes): the only caller is
   `DismissStalenessHandler`; `DocumentStaleness` is not exported from `src/index.ts`, so no host
   implements or calls it.
   The 404 message is `NOT_FOUND` because `mayInitiate` lets an absent document through
   (`absenceIsNotARefusal`, `permission.ts:194`), so a more specific sentence would tell a caller
   that a document they cannot read exists (Q4).
3. **The menu item is "Keep the current translation", offered for a `behind` row with the
   staleness right and `drift.changed > 0`** (`menuItems.ts`) (R1, Q2). The client command `hide`
   becomes `keep` (`useLocaleCommands.ts`, the `MenuOf` type, `useTreeMenu.tsx`,
   `RowControls.tsx`), and the doc line of `useDismissStaleness` follows the new meaning.
   Rejected: keeping the item for a locale behind only for Empty or New fields — it would do
   nothing and name a translation that does not exist. The server method `dismiss`, the route,
   the `"dismiss-staleness"` action (`types/TranslatorAction.ts`, a name hosts write in their
   access rules) and the right `staleness` keep their names: renaming them breaks host config for
   a wording change.
4. **Under an open tree with the translate right denied, `PickFields` renders the locale's menu in
   the footer on its own, in place of the translate button** (R5). `useTreeMenu` builds that menu
   as the closed row does in the same case: `trigger="more"`, labelled "More actions for
   <locale>"; with the translate right it stays the arrow glued to the translate button.
   Rejected: moving the ability check into `FooterAction` — it is shared with `WholeDocument`,
   whose footer is gated whole, and would leave an empty footer there; rendering the menu in the
   row header while the tree is open — the open tree's actions live in its footer
   (`LocaleActions.tsx:47` hides row controls while open), so it would add a second place for
   them. `WholeDocument` needs no change: whole mode is only for a not-translated locale, which
   has no item without the translate right.
5. **A failed keep needs no client change to be shown** (R4, AC7): the error comes through
   `useActionError` into `ErrorLine` (`LocaleActions.tsx:56`), which renders with the tree open or
   closed. The criterion is pinned by a test, not by new code.
6. **README** (R6): the text below is proposed for the owner and goes into `README.md` only once
   approved.
   - Line 102: "**Spot stale translations** — with `provenance` on, a locale whose source moved
     since it was translated is flagged, and can be updated or kept as it is."
   - Line 308, the sentence after "The admin flags a locale whose source has moved since;":
     "an editor can update it, or keep the current translation of the fields whose source changed.
     Fields that came back empty, or were added to the source after the translation, stay flagged
     until a run translates them."

Placement: core `staleness.ts` gains `keptFingerprint`; server `DocumentStaleness.service.ts`
(`dismiss`) and `dismissStaleness.handler.ts`; client `menuItems.ts`, `useLocaleCommands.ts`,
`RowControls.tsx`, `useTreeMenu.tsx`, `PickFields.tsx`, `useDismissStaleness.ts`; `README.md` on
approval. New surface: `keptFingerprint` (callers: `dismiss`; the nullable input is shared with
`isRecordStale`) and the outcome type of `dismiss`; shape-check triggers fired: a nullable
parameter on an exported function, and an exported method's result — both compared above.
Written contract: `keptFingerprint` — what it owes is the per-verdict table in decision 1, pinned
by AC2, AC3, AC4, AC11, AC13. Escalation: none — the edits follow existing seams in each layer
(domain rule, service, handler, client feature); no new seam, dependency or stored shape; the
receipt column keeps its format.

### Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | For a behind row with a Changed field and the staleness right, the menu lists "Keep the current translation"; no file under `src/` still holds "Hide until the source changes" | `menuItems.test.ts`; `grep -rn "Hide until the source changes" src` | test passes; grep prints nothing |
| AC2 | R2 | Given a receipt with `title` at an old hash and `body` `UNANSWERED`, and a source where both moved, when the locale is kept, then `title` records the current hash, `body` is still `UNANSWERED`, and `getStaleness` reads the locale as stale with `body` among the changed leaves | service test in `dismissalWritesTheReceipt.test.ts` | the case passes |
| AC3 | R3 | Given a receipt with no record for `subtitle`, which the source now has, when the locale is kept, then the receipt still has no record for `subtitle`, its verdict is `unrecorded`, and the locale reads as stale | service test in `dismissalWritesTheReceipt.test.ts` (schema gains `subtitle`) | the case passes |
| AC4 | R2, R3 | Given a receipt whose only drift is Changed fields, when the locale is kept, then the locale reads as up to date and names no changed fields | existing case "leaves the locale reading as current, naming no moved leaves" | the case passes |
| AC5 | R4 | Given a source the reader returns nothing for, and separately a collection this plugin does not translate, `dismiss` resolves to `"source-unavailable"` and the receipt is unchanged | service test in `dismissalWritesTheReceipt.test.ts` (the two existing "writes nothing" cases, rewritten) | both cases pass |
| AC6 | R4 | Given the same unreadable source, the dismiss handler answers 404 with message "No such document", and the store's re-base is not called | handler test in `staleness.test.ts` (`findByID` resolving `null`) | the case passes |
| AC7 | R4 | When keeping fails, the row shows the error message, with the tree closed and with it open | component test in `TranslateDocument.test.tsx` (`repository.dismissStaleness` rejecting with a message) | both cases pass |
| AC8 | R5 | Given the translate right denied, the staleness right granted, and Français behind with a Changed field, when its tree is open, then a "More actions for Français" menu in the footer offers "Keep the current translation", and choosing it calls `dismissStaleness` with `target_lng: "fr"` | component test in `TranslateDocument.test.tsx` | the case passes |
| AC9 | R5 | Given the staleness right denied, "Keep the current translation" appears neither on the closed row's menu nor under the open tree | `menuItems.test.ts` and a component test in `TranslateDocument.test.tsx` | the cases pass |
| AC10 | R6 | README lines around 102 and 308 name keeping the current translation and say fields that came back empty or were added stay flagged | owner's review of the proposed text in decision 6, then `grep -n "keep the current translation\|stay flagged" README.md` | the owner approves; grep prints both passages |
| AC11 | R7 | Given a receipt with a record for a field the source no longer has and no other drift, when the locale is kept, then that record is gone and the locale reads as up to date | service test in `dismissalWritesTheReceipt.test.ts` | the case passes |
| AC12 | — | A behind row whose drift is only Empty or New (`changed: 0`) offers no "Keep the current translation" (Q2) | `menuItems.test.ts` | the case passes |
| AC13 | — | A receipt with no per-field map is kept as the current hashes of every field and then reads as up to date (Q1) | existing case "upgrades a receipt nothing could be read from" | the case passes |
| AC14 | — | The package stays green | `bun run test`, `bun run check-types`, `bun run lint` in the package | all tests pass; no type error; 0 lint errors and no new warning in a changed file |

### Pre-flight

Run against the tree before any change (2026-12-07). The affected suites pass today: 9 files,
86 tests (`dismissalWritesTheReceipt`, `DocumentStaleness.service`, the four staleness feature
suites, `menuItems`, `TranslateDocument`, the file-size ceiling).

- AC1 — `grep -rn "Hide until the source changes" src` prints 3 lines (`menuItems.ts:26`,
  `menuItems.test.ts:31`, `TranslateDocument.test.tsx:661`): fails now · change.
- AC2 — the existing case "claims a leaf the receipt never answered" passes, asserting `body` is
  re-based to the current hash: the opposite of AC2, so AC2 fails now · change.
- AC3 — `dismiss` writes `sourceAsItStands` whole (`DocumentStaleness.service.ts:115-123`), which
  includes `subtitle`: fails now · change.
- AC4 — the named case passes now · invariant.
- AC5 — the two existing cases pass with `dismiss` resolving `undefined` (lines 148, 156): fails
  now · change.
- AC6 — the handler answers `ServerResponse.success` after `dismiss` whatever it did
  (`dismissStaleness.handler.ts:46-54`): fails now · change.
- AC7 — `ErrorLine` renders outside the open/closed branch (`LocaleActions.tsx:47-56`), and the
  request layer carries the server's message into the error (`createRequest.ts`); no test pins it
  yet. Expected to pass once written · invariant, by reading; the test is written first and must
  pass on the unchanged code.
- AC8 — `PickFields.tsx:46` renders the footer action, and with it the menu, only under
  `abilities.translate`: fails now · change.
- AC9 — closed row: the existing case "offers no hiding when staleness is not tracked" passes ·
  invariant; open tree: `useTreeMenu` takes the same items · invariant, by reading.
- AC10 — `grep -n "keep the current translation\|stay flagged" README.md` prints nothing: fails
  now · change.
- AC11 — today's full re-base also drops a removed field, so the locale reads as up to date:
  passes now by reading (`dismiss` writes only the current addresses) · invariant.
- AC12 — `menuItemsOf` offers the item for every `behind` row (`menuItems.ts:25`): fails now ·
  change.
- AC13 — the named case passes now · invariant.
- AC14 — `bun run test`: 313 files passed, 1 skipped (3862 tests passed, 16 skipped);
  `bun run check-types`: clean; `bun run lint`: 0 errors, 189 warnings (the script exits 1 today)
  · invariant, passes now on errors and types.

### Risk notes

- High risk, because the change alters what is written to stored receipts and what a shared
  endpoint answers: keeping now writes a different map, and the dismiss route can answer 404
  where it always answered 200. The client is the only caller of the route in this repository;
  the README lists it among the routes that serve the admin and may change.
- After the change a locale behind only for Empty or New fields has no keep item; its only way
  out of "behind" is a translation run. That is the intended reading (Q2) and worth the owner's
  glance.
- `DocumentStaleness.service.ts` is under the per-file ceilings (80 statements, 8 functions,
  `src/__tests__/a-file-stays-small-enough-to-read.test.ts`); the rule lands in the domain, so the
  service only gains a branch.
- `core` never imports from `server`; `keptFingerprint` uses only domain types.
- The open-tree footer with translate denied shows the pick checkboxes with no translate button;
  that is unchanged by this task and not addressed here.
- The plugin is on the 1.0 pre-release line; the README change ships in the same change once the
  owner approves the text.

### Open questions

- [non-blocking] Q1 — a receipt with no per-field map: keep it by writing the current hashes of
  every field? Recommended: yes (decision 1, AC13), the only way such a locale gets a per-field
  baseline without translating again.
- [non-blocking] Q2 — offer the item only when the row has a Changed field? Recommended: yes
  (decision 3, AC12); an item that does nothing reads as broken.
- [non-blocking] Q3 — a collection this plugin does not translate: treat the `null` as
  "source-unavailable" like an unreadable source? Recommended: yes (decision 2, AC5); the
  endpoint refuses that collection earlier, so one rule for one `null` is enough.
- [non-blocking] Q4 — the answer for an unreadable source: 404 with "No such document", from the
  handler? Recommended: yes (decision 2, AC6), for the existence-leak reason given there.
- [non-blocking] Q5 — no receipt at all: stay a silent success? Recommended: yes; without a
  receipt the row is never behind, so the item is not offered.
- [non-blocking] README text in decision 6: approve or reword before it goes into `README.md`.
- [non-blocking] Q6 — Q1 and Q2 meet on a receipt with no per-field map. The admin reads such a
  receipt as every field New (`localeContent.ts:41`), so its row has `changed: 0` and, under
  decision 3, offers no keep item. The `recorded === null` branch of `keptFingerprint` (Q1, AC13)
  is then reachable only by calling the route directly, and such a locale leaves "behind" only
  through a translation run, which is what Q1 meant to avoid. Before this change the old item was
  offered for it. Options: (a) accept it — such receipts come only from pre-0.15.0 digests or a
  column that fails the schema, and the dev database holds none (0 of 8 receipts); (b) offer keep
  for a receipt with no per-field map, which needs the locale state to carry that fact, since its
  drift counts cannot tell it from a receipt whose fields are all New. Recommended: (a) for this
  change; (b) as its own task if such receipts exist in a real project.

### Decisions by the owner

- 2026-12-07 — approved by the owner: build as written, including the README text in decision 6.
