# Translate an up-to-date locale again

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario A07", in English: in the panel "Open translations", Français reads
  `Not translated`, and the Versions tab reads `Versions 1`.

## Steps

1. Open Pages → "Scenario A07" in English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now" and wait until Français reads `Up to date`.
5. Untick Deutsch and Español again, and tick Français.
6. Press "Translate Français". The panel reads `Queued: Français`. Press "Run now" and wait until
   Français reads `Up to date`.
7. Switch the locale to Français and reload the page.

## Expect

- After step 4: Français reads `Up to date just now` and `0 of 4 fields`, unticked.
- After step 5: Français reads `Up to date just now` and `4 of 4 fields`, ticked; the top line
  reads `1 locale · 4 fields` and the button `Translate Français`.
- After step 6: Français reads `Up to date just now`.
- In Français, the Title field reads `fr:Scenario A07`, and the Versions tab reads `Versions 3`:
  each run saved a version.
