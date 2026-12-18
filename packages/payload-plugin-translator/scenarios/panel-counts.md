# Watch the panel count locales and fields as they are ticked

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario A10": in the panel "Open translations", Deutsch, Français and Español read
  `Not translated`, each ticked with `4 of 4 fields`.
- The panel's top line reads `3 locales · 12 fields` and the button `Translate 3 locales`.

## Steps

1. Open Pages → "Scenario A10".
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch.
4. Untick Français.
5. Untick Español.
6. Tick Deutsch again and press "Translate Deutsch". The panel reads `Queued: Deutsch`. Press
   "Run now" and wait until Deutsch reads `Up to date`.
7. Press the arrow beside Deutsch to show its fields, and tick Title and Seo Title.

## Expect

- After step 3: the top line reads `2 locales · 8 fields`, the button `Translate 2 locales`, and
  Deutsch reads `0 of 4 fields`.
- After step 4: the top line reads `1 locale · 4 fields` and the button `Translate Español`.
- After step 5: the top line reads `Tick a locale to translate` and the button `Tick a locale`.
- After step 6: Deutsch is unticked and reads `0 of 4 fields`; Français and Español are ticked
  again; the top line reads `2 locales · 8 fields`.
- After step 7: Deutsch's box is half-ticked and reads `2 of 4 fields`, the field list ends with
  `2 of 4 fields`, the top line reads `3 locales · 10 fields` and the button `Translate 3 locales`.
