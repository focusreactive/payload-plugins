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

**Personal layout**:
The widgets one user has shown or hidden on their dashboard, on top of their role's default layout.
_Avoid_: dashboard preferences, widget settings
