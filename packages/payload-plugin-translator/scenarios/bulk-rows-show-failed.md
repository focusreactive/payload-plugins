# A bulk run that fails is shown on the document's row in the drawer

## Stand

apps/dev with TRANSLATOR_DRY_RUN=fail — every request to the translator fails, and the stand
allows no retries, so the first failure ends the run. Queued translations wait for "Run now" or "Cancel", signed in as
`editor@example.com` / `dev123456`.

## Start

- Pages → "Scenario I03", in English: in the panel "Open translations", Deutsch, Français and
  Español read `Not translated`.
- On the Pages list, "Translate" above the rows carries no count.

## Steps

1. Open Pages and switch the locale to English.
2. In "Search by Title", type `Scenario I03`. Wait until the list reads `1-1 of 1`.
3. Tick the row "Scenario I03" and press "Translate · 1" above the list.
4. Press "Translate · 3" in the drawer "Translate 1 page". Read the row "Scenario I03".
5. Open "Scenario I03", press the translations button in the document header, and press "Run now".
   Wait 60 seconds.
6. Go back to the Pages list, tick the row "Scenario I03" and open the drawer. Hover the word
   `Failed` on its row.

## Expect

- After step 4, the drawer is still open and its row "Scenario I03" reads `Queued`.
- After step 6, the row reads `Failed` with a red mark, and the hint has three lines:
  `de — The translation did not finish because of an unexpected problem. Try again in a moment, and if it keeps failing, ask a developer to look into it.`, `fr — Not started: de failed first` and
  `es — Not started: de failed first`.
- The drawer reads `1 page · 3 locales` and "Translate · 3" can be pressed: the failed page is
  offered again.
