# The bulk Translate button counts articles times locales

## Stand

apps/dev — as set up by the skill. This scenario queues nothing: it ends with "Clear selection",
so "Scenario C08" stays fresh for the scenario that translates it.

## Start

- Articles list in English (`Locale: English` in the header): the button above the list reads
  `Translate`, with no count, so nothing is ticked yet.
- "Scenario C08" has no run queued: its chips read `de: not translated`, `fr: not translated`,
  `es: not translated`.

## Steps

1. Open Articles and switch the locale to English.
2. In "Search by Title", type `Scenario C08`, tick the row "Scenario C08", and press
   "Translate · 1" above the list.
3. Under Into, untick Español.
4. Untick Deutsch.
5. Tick Deutsch and Español again and close the drawer.
6. Change the search to `Scenario C0`. Wait until the list reads `1-8 of 8`.
7. Press "Translate · 1" above the list, then "Add all 8 the list shows".
8. Under Into, untick Español.
9. Tick Español again, press "Clear selection", and close the drawer.

## Expect

- After step 2, the drawer reads `1 article · 3 locales` and the button `Translate · 3`.
- After step 3, it reads `1 article · 2 locales` and `Translate · 2`.
- After step 4, it reads `1 article · 1 locale` and `Translate · 1`.
- After step 7, the drawer is titled `Translate 8 articles`, reads `8 articles · 3 locales` and
  `Translate · 24`, and the button above the list reads `Translate · 8`.
- After step 8, it reads `8 articles · 2 locales` and `Translate · 16`.
- After step 9, the button above the list reads `Translate`, and "Scenario C08" still reads
  `de: not translated`, `fr: not translated`, `es: not translated`.
