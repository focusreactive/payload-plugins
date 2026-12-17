# Translate the ticked rows of the Articles list

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel"; the list
has no "Run now", so each article's run is started from its own translations panel.

## Start

- Articles list in English (`Locale: English` in the header): the Translations chips of
  "Scenario C01" and "Scenario C02" read `de: not translated`, `fr: not translated`,
  `es: not translated`.
- In Français, the Content column of "Scenario C01" and "Scenario C02" reads `<No Content>`.

## Steps

1. Open Articles and switch the locale to English.
2. In "Search by Title", type `Scenario C0`. The list reads `1-8 of 8`.
3. Tick the rows "Scenario C01" and "Scenario C02".
4. Press "Translate · 2" above the list. The drawer "Translate 2 articles" opens and reads
   `2 articles · 3 locales`.
5. Leave Deutsch, Français and Español ticked under Into, and press "Translate · 6". The drawer stays open; close it.
6. Open "Scenario C01", press the translations button in the document header, and press "Run now".
   Wait until the panel reads `Every locale is up to date`.
7. Do the same for "Scenario C02".
8. Open Articles, search `Scenario C0` again, and switch the locale to Français.

## Expect

- Rows "Scenario C01" and "Scenario C02" read `de: translated …`, `fr: translated …`,
  `es: translated …` in the Translations column (`translated just now` right after the run).
- Row "Scenario C03" still reads `de: not translated`, `fr: not translated`, `es: not translated`.
- In Français, the Content column of "Scenario C01" reads `fr:Body of scenario C01.` and of
  "Scenario C02" reads `fr:Body of scenario C02.`; "Scenario C03" reads `<No Content>`.
