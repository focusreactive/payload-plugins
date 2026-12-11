# A run queued from the list shows in the article's own panel

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel". Walk after
bulk-count, which ticks "Scenario C08" but queues nothing.

## Start

- Articles list in English (`Locale: English` in the header): the Translations chips of
  "Scenario C08" read `de: not translated`, `fr: not translated`, `es: not translated`.
- In Español, the Content column of "Scenario C08" reads `<No Content>`.

## Steps

1. Open Articles and switch the locale to English.
2. In "Search by Title", type `Scenario C08`, tick the row "Scenario C08", and press
   "Translate · 1" above the list.
3. With Deutsch, Français and Español ticked under Into, press "Translate · 3".
4. Open "Scenario C08" and press the translations button in the document header.
5. Press "Run now" in the panel and wait until no locale reads `Queued`.
6. Open Articles, search `Scenario C08`, and switch the locale to Español.

## Expect

- After step 4, the panel reads `Queued: Deutsch, Français, Español` with the buttons `Run now` and
  `Cancel · 3`, and Deutsch, Français and Español each read `Queued`.
- After step 5, the panel reads `Every locale is up to date`, and each locale reads
  `Up to date just now`.
- In Español, the Content column of "Scenario C08" reads `es:Body of scenario C08.`, and its chips
  read `de: translated …`, `fr: translated …`, `es: translated …`.
