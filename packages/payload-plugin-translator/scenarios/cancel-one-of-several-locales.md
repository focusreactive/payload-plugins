# Cancel one locale of a queued run and keep the other

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel", so the
run cannot start on its own between steps.

## Start

- Pages → "Scenario A05", in English: in the panel "Open translations", Deutsch, Français and
  Español read `Not translated`.
- In Français, the Title field is empty.

## Steps

1. Open Pages → "Scenario A05" in English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch, so Français and Español are ticked, and press "Translate 2 locales".
4. The panel reads `Queued: Français, Español` with `Run now` and `Cancel · 2`.
5. In the queued list, untick Español, so only Français is ticked, and press "Cancel · 1".
6. Reload the page and open the translations panel again.

## Expect

- After step 5: the panel reads `Queued: Español` with `Run now` and `Cancel · 1`; Français reads
  `Not translated`.
- After step 6: the panel still reads `Queued: Español`, and Français reads `Not translated`.
- In Français, the Title field is still empty.
