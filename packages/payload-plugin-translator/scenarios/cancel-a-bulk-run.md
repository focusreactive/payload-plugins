# Cancel a bulk run from the Articles list

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel", so the
run cannot start on its own between steps 4 and 6.

## Start

- Articles list in English (`Locale: English` in the header): the Translations chips of
  "Scenario C05" read `de: not translated`, `fr: not translated`, `es: not translated`.
- In Français, the Content column of "Scenario C05" reads `<No Content>`.

## Steps

1. Open Articles and switch the locale to English.
2. In "Search by Title", type `Scenario C05`. Wait until the list reads `1-1 of 1`.
3. Tick the row "Scenario C05" and press "Translate · 1" above the list.
4. With Deutsch, Français and Español ticked under Into, press "Translate · 3".
5. The row "Scenario C05" is still ticked. Press "Cancel queued and running" above the list, then
   "Stop 1 run" in the panel that opens.
6. Reload the list, open "Scenario C05" and press the translations button in the document header.
7. Open Articles, search `Scenario C05`, and switch the locale to Français.

## Expect

- After step 4, the chips of "Scenario C05" read `de: queued`, `fr: queued`, `es: queued`, and a
  button `Cancel queued and running (1)` stands left of "Translate", whatever rows are ticked.
- After step 6, the chips read `de: not translated`, `fr: not translated`, `es: not translated`.
- In the document's panel, Deutsch, Français and Español read `Not translated`, no locale reads
  `Queued`, and the button reads `Translate 3 locales`.
- In Français, the Content column of "Scenario C05" still reads `<No Content>`.
