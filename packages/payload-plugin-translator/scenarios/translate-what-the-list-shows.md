# Translate every article a search shows

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel"; the list
has no "Run now", so the run is started from the article's own translations panel.

## Start

- Articles list in English (`Locale: English` in the header): the Translations chips of
  "Scenario C03" read `de: not translated`, `fr: not translated`, `es: not translated`.
- No row is ticked, and the "Translate" button above the list carries no count.

## Steps

1. Open Articles and switch the locale to English.
2. In "Search by Title", type `Scenario C03`. Wait until the list reads `1-1 of 1`.
3. Press "Translate" above the list. The drawer "Translate articles" opens.
4. Press "Add all 1 the list shows".
5. Press "Translate · 3". The drawer stays open; close it.
6. Open "Scenario C03", press the translations button in the document header, and press "Run now".
   Wait until the panel reads `Every locale is up to date`.
7. Open Articles, clear the search, and set Per Page to 25.

## Expect

- After step 4, the drawer is titled `Translate 1 article`, reads `1 article · 3 locales` and
  `1 selected — 1 on this page`, and lists only `Scenario C03`.
- After step 5, the chips of "Scenario C03" read `de: queued`, `fr: queued`, `es: queued`.
- After step 7, "Scenario C03" reads `de: translated …`, `fr: translated …`, `es: translated …`.
- No row outside the search was queued or translated by this run: the ten articles that are not
  `Scenario …` read as they did before step 1 (`How we translate 40,…` reads `de: translated`,
  `Auto-translate on pu…` reads `fr: translated`, every other chip `not translated`).
