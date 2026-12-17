# Translate an article from the list into one locale only

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel"; the list
has no "Run now", so the run is started from the article's own translations panel.

## Start

- Articles list in English (`Locale: English` in the header): the Translations chips of
  "Scenario C04" read `de: not translated`, `fr: not translated`, `es: not translated`.

## Steps

1. Open Articles and switch the locale to English.
2. In "Search by Title", type `Scenario C04`. Wait until the list reads `1-1 of 1`.
3. Tick the row "Scenario C04" and press "Translate · 1" above the list.
4. Under Into, untick Deutsch and Español, so only Français is ticked.
5. Press "Translate · 1". The drawer stays open; close it.
6. Open "Scenario C04", press the translations button in the document header, and press "Run now".
   Wait until no locale reads `Queued`.
7. Open Articles, search `Scenario C04` again, and switch the locale to Français.

## Expect

- After step 4, the drawer reads `1 article · 1 locale` and the button reads `Translate · 1`.
- After step 5, the chips of "Scenario C04" read `de: not translated`, `fr: queued`,
  `es: not translated`.
- After step 7, the chips read `de: not translated`, `fr: translated …`, `es: not translated`.
- In Français, the Content column of "Scenario C04" reads `fr:Body of scenario C04.`
- In Deutsch and in Español, the Content column of "Scenario C04" reads `<No Content>`.
