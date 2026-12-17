# See a queued locale as queued in the list

## Stand

apps/dev — as set up by the skill (a queued run waits for "Run now" or "Cancel").

## Start

- Pages → "Scenario D03": in the panel "Open translations", Deutsch, Français and Español read
  `Not translated`.

## Steps

1. Open Pages → "Scenario D03" with the locale set to English.
2. Press the translations button in the document header ("Open translations").
3. Untick Français and Español, so only Deutsch is ticked, and press "Translate Deutsch".
4. The panel reads `Queued: Deutsch`. Do not press "Run now" or "Cancel".
5. Open Pages. If the list has no Translations column, press "Columns" and turn on "Translations".
6. Type `Scenario D03` into "Search by Title" and read the chips of the row "Scenario D03" in the
   Translations column. Hover each chip for one second, or Tab to it, and read the
   `role="tooltip"` bubble.

## Expect

- The `de` chip shows the mark `◷` and its hint reads `de — queued`.
- The `fr` and `es` chips' hints read `fr — not translated` and `es — not translated`.
