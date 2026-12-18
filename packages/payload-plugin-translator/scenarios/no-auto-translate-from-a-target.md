# Saving an article in another locale queues no automatic translation

## Stand

apps/dev — as set up by the skill. Articles translate themselves only when their English
changes; a save in a target locale is not a source change.

## Start

- Articles → "Scenario F02": in the panel "Open translations", Deutsch, Français and Español
  read `Not translated`, and the panel offers "Translate 3 locales" (no "Cancel" button).
- In Français, the Content field is empty.

## Steps

1. Open Articles → "Scenario F02" and switch the locale to Français.
2. Click into the empty Content field and type `Texte français F02.`
3. Press "Save".
4. Wait 3 seconds and reload the page.
5. Press the translations button in the document header ("Open translations").

## Expect

- The panel has no "Cancel" button and no `Queued:` line: nothing was queued. It offers
  "Translate 2 locales".
- Deutsch and Español read `Not translated`; Français reads `Written by hand`.
- In Français, the Content field reads `Texte français F02.`
