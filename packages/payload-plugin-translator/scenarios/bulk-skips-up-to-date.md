# A bulk run leaves an up-to-date locale alone

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel"; the list
has no "Run now", so each run is started from the article's own translations panel.

## Start

- Articles → "Scenario C06", in English: in the panel "Open translations", Deutsch, Français and
  Español read `Not translated`.

## Steps

1. Open Articles → "Scenario C06" in English and press the translations button in the document
   header.
2. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français". Press
   "Run now" and wait until Français reads `Up to date just now`.
3. Wait two minutes, so that Français reads `Up to date 2 minutes ago` after a reload.
4. Open Articles, type `Scenario C06` in "Search by Title", tick the row "Scenario C06" and press
   "Translate · 1" above the list.
5. Keep Deutsch, Français and Español ticked under Into, and press the "Translate · 3" button. The drawer stays open; close it.
6. Open "Scenario C06", press the translations button in the document header, and press "Run now".
   Wait until no locale reads `Queued`.

## Expect

- In the drawer, the tip beside `1 article · 3 locales` reads
  `Only what is behind the original is translated.`
- After step 5, the chips of "Scenario C06" read `de: queued`, `es: queued`, and `fr: translated …`:
  Français is not queued again.
- After step 6, the panel reads `Every locale is up to date`; Deutsch and Español read
  `Up to date just now`, and Français still reads `Up to date 2 minutes ago` (or later), not
  `just now`.
