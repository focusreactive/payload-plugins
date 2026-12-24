# Cancel a queued translation

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel", so the
run cannot start on its own between steps 3 and 5.

## Start

- Pages → "Contact": in the panel "Open translations", Español reads `Not translated`.
- In Español, the Title field is empty.

## Steps

1. Open Pages → "Contact".
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Français, so only Español is ticked, and press "Translate Español".
4. Wait 70 seconds. The panel still reads `Queued: Español`.
5. Press "Cancel · 1".
6. Reload the page and open the translations panel again.

## Expect

- The panel reads `Translate 3 locales`, and Español reads `Not translated`: no run is queued.
- In Español, the Title field is still empty.
