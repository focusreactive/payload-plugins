# See a just-translated locale as translated in the list

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario D02": in the panel "Open translations", Deutsch, Français and Español read
  `Not translated`.

## Steps

1. Open Pages → "Scenario D02" with the locale set to English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now".
5. Wait until Français reads `Up to date`.
6. Open Pages. If the list has no Translations column, press "Columns" and turn on "Translations".
7. Type `Scenario D02` into "Search by Title" and, within a minute of step 5, read the chips of
   the row "Scenario D02" in the Translations column. Hover each chip for one second, or Tab to it, and read the
   `role="tooltip"` bubble.

## Expect

- The `fr` chip's hint reads `fr — translated just now`.
- The `de` and `es` chips' hints read `de — not translated` and `es — not translated`.
