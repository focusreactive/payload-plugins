# Saving an English article queues its automatic translation

## Stand

apps/dev — as set up by the skill. Articles translate themselves into Deutsch, Français and
Español whenever their English Content changes on a save (Articles have no drafts). Queued runs
wait for "Run now" or "Cancel", so the run stays queued.

## Start

- Articles → "Scenario F01": in the panel "Open translations", Deutsch, Français and Español
  read `Not translated`, and the panel offers "Translate 3 locales" (no "Cancel" button).
- In Français, the Content field is empty.

## Steps

1. Open Articles → "Scenario F01" and switch the locale to English.
2. Click at the end of the Content text `Body of scenario F01.` and type ` Revised.`
3. Press "Save".
4. Wait 3 seconds and reload the page.
5. Press the translations button in the document header ("Open translations").

## Expect

- Hovering the translations button for one second shows a `role="tooltip"` bubble reading
  `Translation in progress…`.
- The panel reads `Queued: Deutsch, Français, Español` and offers "Cancel · 3".
- In Français, the Content field is still empty: the run is only queued.
