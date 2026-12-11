# Saving an English article without a change queues no automatic translation

## Stand

apps/dev — as set up by the skill. Articles translate themselves only when a save changes their
English Content.

## Start

- Articles → "Scenario F04": in the panel "Open translations", Deutsch, Français and Español
  read `Not translated`, and the panel offers "Translate 3 locales" (no "Cancel" button).

## Steps

1. Open Articles → "Scenario F04" and switch the locale to English.
2. Click at the end of the Content text `Body of scenario F04.`, type `x`, then press Backspace,
   so the text reads `Body of scenario F04.` again.
3. Press "Save". The Last Modified time in the header changes: the save went through.
4. Wait 3 seconds and reload the page.
5. Press the translations button in the document header ("Open translations").

## Expect

- The panel offers "Translate 3 locales" and has no "Cancel" button: nothing was queued.
- Deutsch, Français and Español read `Not translated`.
