# Undo the translation of one field

## Stand

apps/dev — as set up by the skill.

## Start

- Playgrounds → Scenario E02, in English, has in its Deep Nest block, on the Meta tab, Seo Title
  `SEO title from the named Meta tab (en)`.
- In Français, the Seo Title field is empty.

## Steps

1. Open Playgrounds → Scenario E02 and switch the locale to Français.
2. In the Deep Nest block, on the Meta tab, type `Titre écrit à la main` into the Seo Title field.
3. Above the Seo Title field, press "EN → FR" ("Translate Seo Title from English into Français").
4. Wait until the Seo Title field reads `fr:SEO title from the named Meta tab (en)` and the control
   above it offers "Undo" and "Again".
5. Press "Undo". Do not save.

## Expect

- The Seo Title field reads `Titre écrit à la main` again.
- The control above it reads `EN → FR` again, without "Undo" or "Again".
