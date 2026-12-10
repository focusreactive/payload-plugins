# The translations panel on a global — UI design

Status: proposed, waiting for the owner's acceptance. The wording, the states and the layout test of the
client step are built only after it.

Derived from the design system artifact "Translator admin UI"
(https://claude.ai/artifact/U3xDSUCMP4pTBC1SZcjX82), the mocks artifact "Translator UI Mockups"
(https://claude.ai/artifact/D6K6yr84p5Zbcu8NC5LWXd), `2026-12-08-the-panel-on-shared-parts.design.md`,
`2026-12-09-the-bulk-panel-on-shared-parts.design.md` and the plugin UI rules. Nothing is invented: the
global panel is the document panel, placed on another edit view. The new global screens are not yet in
either artifact; adding them is a separate edit that waits for the acceptance of this document.

## Placement

The panel opens from the same trigger as on a collection document: the translate icon button in the slot
Payload renders beside the document controls. On a global that slot is
`admin.components.elements.beforeDocumentControls`; on a collection document it is
`admin.components.edit.beforeDocumentControls`. The trigger is the document panel's trigger, its status
marker included (`PanelStatusMarker`: none, fresh, stale, running, failed), and it opens the same side
drawer (`SideDrawer`) with the same close control and the same focus return.

The panel exists on a global exactly when the plugin's gate lets the caller translate, as on a collection
document. An unlisted global has no panel. A global that was never saved shows the panel with every locale
as nothing yet.

## One layout

Three levels carry translation controls: the collection list (the bulk panel), a collection document, and
a global. One layout holds across them. A level changes the content of a part, never its place.

Top to bottom in the drawer, in this order and in no other:

1. Header: the heading, the source locale ("From English"), the tags legend when any row draws a tag, the
   close control.
2. Run bar (`RunBar`): the one line of what the run is or would be, and the run controls
   (translate, run now, cancel, retry, the rebuild question behind the arrow).
3. Body: one row per target locale (`LocaleRowView`: ticking choice, locale name, `LocaleStatus`, the row's
   action), with a row's fields (`FieldTree`) and notes (`LocaleNotes`) under it; then the auto-translate
   line when the entry has auto-translate.
4. Footer: the drafts line.

A global and a collection document draw these four parts from the same components, in the same order, at
the same sizes. The bulk panel keeps its own selection column, and the same run bar and footer, in the
same relative order. Any part drawn at one level and not another appears in the table below with the fact
that forces it.

## What differs on a global

| Part | Collection document | Global | Forced by |
| ---- | ------------------- | ------ | --------- |
| Selection column and list controls | Only the bulk panel has them | None | A global is one document: there is no list to select from. |
| Heading | "Translations" | "Translations", with the global's label named beside it | A global has a label of its own and no id or title, so the label is what says which document this is. |
| Drafts footer | Shown when the collection keeps drafts | Shown when the global keeps drafts (its own `versions.drafts`) | Drafts are a property of each document type; a global's setting is independent of a collection's of the same slug. |
| Empty-state title | "This collection has nothing to translate into." | "Nothing to translate into." | The cause is the project's locale configuration, which is the same at every level; a collection-only noun would be false on a global. |
| Document identity in requests | collection and id | the global's slug alone | A global has no id. The reader of the panel sees none of it. |

Nothing else differs. The ticking choice, the row actions, the run bar words, the rebuild dialog, the tags
and the failure notice are the document panel's, unchanged.

## States

Each state shows the same elements as on a collection document, with the same words.

- No translations yet. Every target row reads "Not translated" with its row action. The run bar line is
  "Tick a locale to translate" until a row is ticked, then "Translate German" (or a count). The trigger's
  marker is none. A global that was never saved is in this state.
- Running. The trigger's marker is the blue running dot. The affected rows read "Translating, queued 2 min
  ago" or "Queued"; the run bar line reads "Translating German — 1 of 2 locales" with Cancel and Run now.
  A run that has made no progress for the quiet period reads "No news since 10:42".
- Stale. The trigger's marker is the stale mark. A locale whose original moved reads with its drift
  summary and the tag that explains it; the run bar offers "Translate German" for the locales behind and
  "Keep the current translation" per row. Where the global has a list that changed, the linked rows are
  matched by the plugin and no append-or-replace question is asked for them.
- No access. When the plugin's gate refuses the caller, the panel is absent: no trigger, no drawer. When
  the gate allows it and the global's own access rules refuse the record, the panel shows the document
  panel's load-failure notice ("Couldn’t load the translation status. Nothing was changed. …" with
  "Try again"), the same as on a collection document the caller may not read.

The failed state (a run that ended in error) and the loading state are the document panel's, unchanged.
