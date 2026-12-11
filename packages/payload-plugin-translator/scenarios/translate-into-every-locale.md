# Translate a page into every locale in one run

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario A03": in the panel "Open translations", Deutsch, Français and Español read
  `Not translated`, all three ticked.

## Steps

1. Open Pages → "Scenario A03".
2. Press the translations button in the document header ("Open translations").
3. Leave all three locales ticked and press "Translate 3 locales".
4. The panel reads `Queued: Deutsch, Français, Español` and the buttons `Run now` and `Cancel · 3`.
   Press "Run now".
5. Wait until every locale reads `Up to date`.
6. Switch the locale to Deutsch, then Français, then Español, reloading the page each time.

## Expect

- The panel's top line reads `Every locale is up to date` and the button `Up to date`; Deutsch,
  Français and Español each read `Up to date just now` and `0 of 4 fields`, unticked.
- In Deutsch, the Title field reads `de:Scenario A03`, Seo Title `de:Scenario A03 SEO`,
  Meta Description `de:Meta description of scenario A03.`, and the Hero section's Title
  `de:Scenario A03 hero`.
- In Français, the same fields read `fr:Scenario A03`, `fr:Scenario A03 SEO`,
  `fr:Meta description of scenario A03.` and `fr:Scenario A03 hero`.
- In Español, the same fields read `es:Scenario A03`, `es:Scenario A03 SEO`,
  `es:Meta description of scenario A03.` and `es:Scenario A03 hero`.
- The Slug field reads `scenario-a03` in every locale.
