# See a translated locale fall behind in the list after the English source changes

## Stand

apps/dev — as set up by the skill (provenance is on).

## Start

- Pages → "Scenario D04": in the panel "Open translations", Deutsch, Français and Español read
  `Not translated`.
- In English, its Seo Title field reads `Scenario D04 SEO`.

## Steps

1. Open Pages → "Scenario D04" with the locale set to English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now".
5. Wait until Français reads `Up to date`, close the panel and reload the page.
6. Change the Seo Title field to `Scenario D04 SEO changed` and press "Publish changes".
7. Open "Open translations" again: Français reads `1 Changed`.
8. Open Pages. If the list has no Translations column, press "Columns" and turn on "Translations".
9. Type `Scenario D04` into "Search by Title" and read the chips of the row "Scenario D04" in the
   Translations column. Hover each chip for one second, or Tab to it, and read the
   `role="tooltip"` bubble.

## Expect

- The `fr` chip tells the locale is behind its English source: its hint reads
  `fr — behind`, not `fr — translated …`.
- The `de` and `es` chips' hints read `de — not translated` and `es — not translated`.
