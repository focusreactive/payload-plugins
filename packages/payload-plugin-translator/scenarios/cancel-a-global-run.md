# Cancel the queued translation of the header

## Stand

apps/dev — as set up by the skill. The seed queues automatic translations of the header into
Deutsch, Français and Español; queued runs wait for "Run now" or "Cancel", so the run cannot start
on its own.

## Start

- Globals → Header: the translations button reads `Translation in progress…`, and in its panel
  Español is part of the queued run.
- In Español, the Announcement field is empty.

## Steps

1. Open Globals → Header and switch the locale to English.
2. Press the translations button in the document header ("Open translations").
3. Press "Cancel · 3" ("Cancel the translation of Deutsch, Français, and Español").
4. Reload the page and open the translations panel again.
5. Switch the locale to Español.

## Expect

- The panel has no "Cancel" button, and Español reads `Not translated`: no run is queued.
- In Español, the Announcement field is still empty.
