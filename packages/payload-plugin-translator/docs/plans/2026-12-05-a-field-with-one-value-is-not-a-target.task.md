## Task — a field with one value is not a translation target

### Scope

The per-field route translates a field the document path refuses. `resolveFieldSubtree` admits a
leaf on its type alone, while every other reader of the same question also asks whether the field
is stored per locale. Translating a field that is not localized writes the target language into
the one value every locale reads, so the source text is replaced everywhere at once.

In:

- `resolveFieldSubtree`: a leaf that is not stored per locale is refused.
- A resolution status of its own for that refusal, so the notice can say why.
- The route's notice for the new status.
- Tests for the refusal, for the reason it gives, and for the three neighbouring statuses.

Out:

- `isTranslatableLeaf` and the document path. They already ask the question; nothing changes there.
- The selection rule itself. A design dated 2026-12-02 replaces `localized` as the selector with an
  opt-in wrapper and moves this question to a startup check. It is unimplemented and carries four
  open questions. This task is the guard that design keeps, placed where the defect is today; when
  the startup check lands it supersedes this one.
- What a run with no requester does. Settled below and deliberately unchanged.

### Decisions

**The guard is the predicate the package already has, not a new comparison.**
`isLocalizedFieldLike` is the package's name for "stored per locale", and three readers already
call it beside the exclusion check — the content projection, the fields language, and the document
state's excluded labels. The per-field route is the fourth reader of the same question and the only
one that does not ask it. The rejected alternative was an inline `field.localized !== true` at the
call site, which spells a fourth time what the package already names once.

**The refusal gets its own status rather than joining `not-translatable`.**
`FieldSubtreeResolution` already separates `excluded` and `localized-list-ancestor` from
`not-translatable`, and its own docblock gives the reason: the notice has to say *why*, because a
deliberate opt-out and a wrong field type are different answers for the person reading them. A
field that holds real text but one value for every locale is a third answer, and folding it into
"Nothing to translate in this field" would state something untrue — there is text, and it must not
be written. The rejected alternative was folding it in: two lines instead of six, at the cost of a
notice that misleads exactly the person who has to fix the schema.

**Nothing moves to startup in this task.** The 2026-12-02 design puts this check at configuration
time, where it would also catch the document path and report every offending field by path. That is
the better home and it is not this task: the design changes what selects a field at all, lists four
questions to settle before code, and has no build sequence. A six-line guard at the defect is not an
investment that design has to unwind.

**A run that names no requester keeps writing unchecked, and that stays true.**
It was raised alongside this defect because the 0.x line refuses such a run. Here it is not a hole.
Every route answers 401 to a request without a user before any handler sees it, so the enqueue path
cannot produce one; the only remaining producer is a save that carries no user at all, where there
is no person whose rights could be asked. The behaviour is stated where it lives, typed so that
"nobody" is a distinct answer from "an actor this project cannot name", and held by a test that
pins reading unchecked to the case where there is nobody to read as. Refusing instead would stop
auto-translate on seeds, migrations, Local API writes and other plugins' hooks, silently, to close
a path that has no caller. The 0.x line needs its own answer because its routes admit a request the
plugin itself never checks for a user.

**New surface:** a member on each of two unions. `FieldSubtreeResolution` is internal to this
module, read only by the route handler. `FieldTranslationReason` is not re-exported from the
package entry point, but it crosses the wire: the admin control reads `notice.reason` and branches
on it, so a reason is a contract with the client even though a host never names the type. The
control gives one reason a view of its own and renders the rest as the notice they carry, so this
one needs no client change — it arrives as a warning with its message. The shape check fired on
both members; the two shapes compared are recorded above.

**Written contract:** none beyond the status union, which the handler's exhaustive switch already
enforces.

**Escalate:** no. One module, one predicate already in use, no new seam.

### Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| 1 | A `text` leaf that is not stored per locale is not resolved. | Unit test on `resolveFieldSubtree` with `{ name: "sku", type: "text" }`. | The status is not `resolved`. |
| 2 | The refusal names its reason. | The same test. | The status is the new one, distinct from `not-translatable` and `excluded`. |
| 3 | The route tells the caller what happened, without asserting anything untrue. | Handler test through the field route with that field. | The response is a no-op warning whose text says the field is not marked localized itself and names the remedy, rather than "Nothing to translate" or a claim about how the value is stored. |
| 4 | A localized leaf is still resolved. | Unit test with `{ name: "title", type: "text", localized: true }`. | The status is `resolved` and the schema carries that field. |
| 5 | An opted-out localized leaf still reports `excluded`. | The existing `resolveFieldSubtree` test. | Unchanged and green. |
| 6 | A leaf under a localized array still reports `localized-list-ancestor`. | The existing test. | Unchanged and green. |
| 7 | The document path is untouched. | `git diff --stat` over `src/core/domain/content-projection/`. | No change in that directory. |
| 8 | The package stays green and introduces no analyzer finding. | `bun run test`, `bun run check-types`, and a two-run lint delta against this task's base commit. | Tests and types pass; the delta reports nothing introduced. |
| 9 | The touched file stays under the ceilings. | `src/__tests__/a-file-stays-small-enough-to-read.test.ts`. | Passes without the file joining the frozen list. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–3 | must fail — the route resolves the field today | **fail**: with `{ name: "sku", type: "text" }` the status is `resolved`, so the value would be translated and written. |
| 4 | must pass — a "stays true" criterion | **pass**: a localized leaf resolves today. |
| 5–6 | must pass — "stays true" criteria | **pass**: both statuses are returned today and covered. |
| 7–9 | must pass | **pass**: 3516 passed / 16 skipped, types clean, ceilings held. |

### Risk notes

- **Risk classification: low.** One branch in one function, behind a predicate three other readers
  already use, with the opposite case covered by a criterion that passes before the change.
- **A field stored per locale through an ancestor is not affected.** A leaf under a localized array
  is refused earlier, by `localized-list-ancestor`. A leaf under a localized group reaches this
  branch, and the document path already refuses it for the same reason, so the two paths agree
  after this change rather than diverging.
- **A host may be translating such a field today and lose it.** That is the point: the write was
  replacing the source text in every locale. The notice has to be clear enough that the schema gets
  fixed rather than the plugin blamed, which is why the status is its own.
