# User scenarios

What an editor does with the translator in the admin, and what they should then see. An agent
walks them on `apps/dev` before a release with the `walk-scenarios` skill, which also holds the
file format.

Each scenario works on a target of its own, so they run in any order on one seeded database. The
`Scenario …` documents are seeded with `SEED_SCENARIOS=1`; the target of each is named here and in
the scenario's `Start`.

The stand signs in as `admin@example.com`, who holds every right, unless a scenario's `Stand` names
another user. The users, all with the password `dev123456`; the author, the editor and the admin
are seeded only with `SEED_SCENARIOS=1`:

| User | Roles | Translator rights in apps/dev |
| --- | --- | --- |
| `dev@example.com` | none | translate |
| `author@example.com` | author | translate |
| `editor@example.com` | editor | translate, translate in bulk, publish |
| `admin@example.com` | admin | every right, including acting on runs others queued |

## A. Translate a document

| Scenario | Target | What it shows |
| --- | --- | --- |
| [translate-a-document](translate-a-document.md) | page Careers | one locale, run now, the others untouched |
| [cancel-a-queued-translation](cancel-a-queued-translation.md) | page Contact | a cancelled run leaves the locale as it was |
| [translate-into-every-locale](translate-into-every-locale.md) | page Scenario A03 | all locales in one run |
| [translate-chosen-fields](translate-chosen-fields.md) | page Scenario A04 | only the fields ticked in a locale are written |
| [cancel-one-of-several-locales](cancel-one-of-several-locales.md) | page Scenario A05 | cancelling the ticked locale keeps the other queued |
| [translate-a-draft](translate-a-draft.md) | page Scenario A06 | a translation of a draft stays a draft |
| [translate-again](translate-again.md) | page Scenario A07 | an up-to-date locale can be translated again |
| [hand-written-locale](hand-written-locale.md) | page Scenario A08 | a locale written by hand is told apart and not overwritten unasked |
| [translate-and-publish](translate-and-publish.md) | page Scenario A09 | a translation waits as a draft until Publish changes |
| [panel-counts](panel-counts.md) | page Scenario A10 | the panel's count of locales and fields follows the ticks |
| [close-and-reopen-the-panel](close-and-reopen-the-panel.md) | page Scenario A11 | a queued run is still shown after the panel is reopened |
| [translation-survives-reload](translation-survives-reload.md) | page Scenario A12 | translated values are saved, not only shown |

## B. Translate a global

| Scenario | Target | What it shows |
| --- | --- | --- |
| [translate-a-global-field](translate-a-global-field.md) | Header, fr Announcement | one field of a global, in place |
| [translate-the-footer](translate-the-footer.md) | Footer, fr | the whole global through its panel |
| [header-auto-translation-on-save](header-auto-translation-on-save.md) | Header, English nav label | saving English queues the auto-translation; walk after cancel-a-global-run, which clears the run the seed queued |
| [cancel-a-global-run](cancel-a-global-run.md) | Header, es | the queued run of a global can be cancelled |
| [undo-a-global-field](undo-a-global-field.md) | Header, de Announcement (not saved) | Undo puts the field back as it was |
| [footer-field-has-no-control](footer-field-has-no-control.md) | Footer | a field not wrapped for translation has no control |

## C. Translate a collection in bulk

| Scenario | Target | What it shows |
| --- | --- | --- |
| [translate-ticked-rows](translate-ticked-rows.md) | articles Scenario C01, C02 | the ticked rows are translated |
| [translate-what-the-list-shows](translate-what-the-list-shows.md) | articles Scenario C03 (search) | "Add all … the list shows" takes the filtered view |
| [bulk-into-one-locale](bulk-into-one-locale.md) | article Scenario C04 | only the locales ticked under Into are written |
| [cancel-a-bulk-run](cancel-a-bulk-run.md) | article Scenario C05 | a queued bulk run can be cancelled |
| [bulk-skips-up-to-date](bulk-skips-up-to-date.md) | article Scenario C06 | a locale already up to date is not translated again |
| [bulk-selection-survives-navigation](bulk-selection-survives-navigation.md) | article Scenario C07 | the ticked rows are kept when the editor leaves and returns |
| [bulk-count](bulk-count.md) | article Scenario C08 | Translate · N counts documents times locales as ticked |
| [bulk-shows-in-the-document](bulk-shows-in-the-document.md) | article Scenario C08 | a bulk run shows in the document's own panel |

## D. Status in the list

| Scenario | Target | What it shows |
| --- | --- | --- |
| [status-not-translated](status-not-translated.md) | page Scenario D01 | a fresh document reads not translated in every locale |
| [status-after-translation](status-after-translation.md) | page Scenario D02 | the translated locale reads translated in the list |
| [status-while-queued](status-while-queued.md) | page Scenario D03 | a queued locale reads queued in the list |
| [status-after-source-edit](status-after-source-edit.md) | page Scenario D04 | editing the source marks the translated locale behind in the list |

## E. Translate one field

| Scenario | Target | What it shows |
| --- | --- | --- |
| [translate-a-nested-field](translate-a-nested-field.md) | playground Scenario E01 | a field inside group, collapsible and row |
| [undo-a-field](undo-a-field.md) | playground Scenario E02 | Undo restores the value before the translation |
| [translate-a-field-again](translate-a-field-again.md) | playground Scenario E03 | Again translates the field anew |
| [field-translation-needs-save](field-translation-needs-save.md) | playground Scenario E04 | a field translation is lost without Save |
| [translate-a-field-in-an-array](translate-a-field-in-an-array.md) | playground Scenario E05 | a field inside an array or a block |

## F. Auto-translate on save

| Scenario | Target | What it shows |
| --- | --- | --- |
| [auto-translate-on-save](auto-translate-on-save.md) | article Scenario F01 | saving English queues every target locale |
| [no-auto-translate-from-a-target](no-auto-translate-from-a-target.md) | article Scenario F02 | saving another locale queues nothing |
| [auto-translation-runs](auto-translation-runs.md) | article Scenario F03 | the queued auto-translation writes every locale |
| [no-auto-translate-without-change](no-auto-translate-without-change.md) | article Scenario F04 | saving without a change queues nothing |

## G. Stale translations

| Scenario | Target | What it shows |
| --- | --- | --- |
| [source-edit-marks-behind](source-edit-marks-behind.md) | page Scenario G01 | a changed source field puts the locale behind, with the count |
| [retranslate-only-changed](retranslate-only-changed.md) | page Scenario G02 | translating a behind locale rewrites only the changed field |
| [keep-the-current-translation](keep-the-current-translation.md) | page Scenario G03 | the locale can be marked current without translating |

## H. Rights

| Scenario | Target | What it shows |
| --- | --- | --- |
| [staff-translates-a-document](staff-translates-a-document.md) | page Scenario H01 | a user with only translate can translate a document |
| [staff-has-no-bulk](staff-has-no-bulk.md) | Articles list | no bulk Translate above the list without translate in bulk |
| [editor-translates-in-bulk](editor-translates-in-bulk.md) | page Scenario H03 (Pages list) | an editor has bulk translation |
| [cancel-a-run-someone-else-queued](cancel-a-run-someone-else-queued.md) | page Scenario H05 | an admin can cancel a run an editor queued |
| [editor-cannot-cancel-others](editor-cannot-cancel-others.md) | page Scenario H06 | an editor cannot cancel a run an admin queued |

## I. When translation fails

Stand: `TRANSLATOR_DRY_RUN=fail`, so the fake translator fails every request.

| Scenario | Target | What it shows |
| --- | --- | --- |
| [failed-run](failed-run.md) | page Scenario I01 | a failed run says so, and the locale is left as it was |
| [retry-a-failed-run](retry-a-failed-run.md) | page Scenario I02 | a failed locale can be tried again |
| [bulk-rows-show-failed](bulk-rows-show-failed.md) | page Scenario I03 (Pages list) | a failed bulk run is shown on the document's row, with one line per locale |
| [failed-field-translation](failed-field-translation.md) | playground "Deep nest — draft copy (en)", fr Title | a failed field translation says so and keeps the value |

## J. Hints

| Scenario | Target | What it shows |
| --- | --- | --- |
| [hints-look-the-same](hints-look-the-same.md) | page Scenario J01 (Pages list) | every hint is one bordered bubble, in both themes, at 800 px, and flips at the top edge |

## Not covered yet

- A field kept out with `withFieldTranslation(field, { exclude: true })`: no such field in apps/dev.
- A hand edit made in a locale after it was translated: the panel has no state for it yet.
- The publish right: the admin never asks to publish what it translates, so the right is asked only
  by an API call with `publish_on_translation`.
- Cancelling a whole collection's queue without the right to cancel others' runs: it needs a
  collection no other scenario queues on.
- The wording of rich text: the fake translator reorders rich-text segments, so a rich-text value
  describes the fake, not the plugin.
