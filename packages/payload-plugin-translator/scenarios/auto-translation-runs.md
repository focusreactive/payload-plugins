# The queued automatic translation of an article writes every locale

## Stand

apps/dev — as set up by the skill. Articles translate themselves into Deutsch, Français and
Español whenever their English Content changes on a save. Queued runs wait for "Run now".

## Start

- Articles → "Scenario F03": in the panel "Open translations", Deutsch, Français and Español
  read `Not translated`, and the panel offers "Translate 3 locales" (no "Cancel" button).
- In the Articles list in Français, the Content column of "Scenario F03" reads `<No Content>`.

## Steps

1. Open Articles → "Scenario F03" and switch the locale to English.
2. Click at the end of the Content text `Body of scenario F03.` and type ` Revised.`
3. Press "Save".
4. Wait 3 seconds and reload the page.
5. Press the translations button in the document header ("Open translations").
6. The panel reads `Queued: Deutsch, Français, Español`. Press "Run now".
7. Wait until all three locales read `Up to date`.
8. Open the Articles list and switch the locale to Français, then to Deutsch, then to Español.

## Expect

- The panel reads `Every locale is up to date`, and Deutsch, Français and Español read
  `Up to date`.
- In the Articles list, the Content column of "Scenario F03" reads
  `fr:Body of scenario F03. Revised.` in Français, `de:Body of scenario F03. Revised.` in
  Deutsch and `es:Body of scenario F03. Revised.` in Español.
- In English, it reads `Body of scenario F03. Revised.`
