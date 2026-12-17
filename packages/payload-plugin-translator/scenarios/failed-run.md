# See a failed translation run, and the locale left as it was

## Stand

apps/dev with TRANSLATOR_DRY_RUN=fail — every request to the translator fails with
`forced translation failure`. Queued translations wait for "Run now" or "Cancel".

## Start

- Pages → "Scenario I01": in the panel "Open translations", Français reads `Not translated`.
- In Français, the Title and Seo Title fields are empty.
- In the Pages list, the "Translations" column of "Scenario I01" shows the fr chip with the hint
  `fr — not translated`.

## Steps

1. Open Pages → "Scenario I01" and switch the locale to Français.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. Press "Run now".
5. Wait 60 seconds, reload the page and open the translations panel again.
6. Open the Pages list and hover the fr chip of "Scenario I01" for one second, or Tab to it, and read
   the `role="tooltip"` bubble.

## Expect

- The panel's top line reads `Français failed`, in place of `Translating Français — 1 of 1 locale`:
  the run has ended.
- The panel offers "Retry" beside the top line.
- In the Pages list, the fr chip of "Scenario I01" has a hint that starts with
  `fr — the run failed:`.
- In Français, the Title and Seo Title fields are still empty: nothing was written.
