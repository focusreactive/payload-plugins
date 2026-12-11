# Try a failed translation again

## Stand

apps/dev with TRANSLATOR_DRY_RUN=fail — every request to the translator fails, the retry
included. Queued translations wait for "Run now" or "Cancel".

## Start

- Pages → "Scenario I02": in the panel "Open translations", Français reads `Not translated`.
- In Français, the Title field is empty.

## Steps

1. Open Pages → "Scenario I02" and switch the locale to Français.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. Press "Run now".
5. Wait 60 seconds, reload the page and open the translations panel again. Its top line reads
   `Français failed`.
6. Press "Retry" ("Repeats the translation of Français.").
7. Wait 60 seconds, reload the page and open the translations panel again.

## Expect

- After step 6 the panel shows the run as under way again: its top line reads
  `Queued: Français` or `Translating Français — 1 of 1 locale`.
- After step 7 the panel's top line reads `Français failed` again, with "Retry" offered: the
  retry ended, it is not left under way.
- In Français, the Title field is still empty.
