# Close the panel on a queued run and open it again

## Stand

apps/dev — as set up by the skill. Queued translations wait for "Run now" or "Cancel", so the
run stays queued through every step.

## Start

- Pages → "Scenario A11", in English: in the panel "Open translations", Deutsch, Français and
  Español read `Not translated`.

## Steps

1. Open Pages → "Scenario A11" in English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Close the panel with "Close panel" (the cross).
5. Open the panel again with the translations button.
6. Reload the page, close the panel if it is open, and read the translations button; then open the
   panel again.

## Expect

- After step 4: the translations button carries a dot and its name reads
  `Open translations — Translation in progress…`.
- After step 5: the panel reads `Queued: Français` with `Run now` and `Cancel · 1`; Français reads
  `Queued`, Deutsch and Español read `Not translated`.
- After step 6: the translations button still carries the dot and the name
  `Open translations — Translation in progress…`, and the panel again reads `Queued: Français`
  with `Run now` and `Cancel · 1`.
