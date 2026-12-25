# Admin kit

The language of `@focus-reactive/payload-plugin-admin-kit`: a Payload admin tailored to how a project's editors work, where every number reads as the viewer and matches the list it opens.

## Language

**Viewer list**:
The admin list a viewer would see for a collection, narrowed by a where, a saved view, the dashboard's range or a draft choice. Its count, its rows and its link always describe the same documents.
_Avoid_: list query, filtered count, list read

**Saved view**:
A shared Payload query preset, named by its title on a collection.
_Avoid_: preset (alone), chip, filter

**Widget query**:
The **viewer list** a widget reads, narrowed by its own filter, draft choice and the dashboard's range, with the totals and link that come from it.
_Avoid_: narrowing, widget filter

**Queue**:
A saved view given a key in the kit's options, so sidebar entries and the `queue` widget can name it.
_Avoid_: work queue, saved queue

**Area**:
One group of the sidebar as a person meets it: an icon with a caption on the **rail**, and a panel with that group's links. Home is the area the kit adds.
_Avoid_: section (a set of areas), tab, menu

**Rail**:
The narrow column of areas that stays on screen when the sidebar is collapsed.
_Avoid_: icon strip, collapsed sidebar

**Pin**:
A sidebar link one user keeps on their Home panel.
_Avoid_: favourite, bookmark, shortcut

**Recent document**:
A document one user opened or saved in the admin, shown in the sidebar while they may still read it.
_Avoid_: recent activity (the widget, which shows everyone's edits), history

**Personal layout**:
The widgets one user has shown or hidden on their dashboard, on top of their role's default layout.
_Avoid_: dashboard preferences, widget settings
