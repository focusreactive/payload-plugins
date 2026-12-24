# A field translation that is not saved is lost

## Stand

apps/dev — as set up by the skill.

## Start

- Playgrounds → Scenario E04, in English, has in its Deep Nest block, on the Meta tab,
  Seo Description `SEO description textarea from the named Meta tab (en).`
- In Français, the Seo Description field is empty.

## Steps

1. Open Playgrounds → Scenario E04 and switch the locale to Français.
2. In the Deep Nest block, on the Meta tab, above the Seo Description field, press "EN → FR"
   ("Translate Seo Description from English into Français").
3. Wait until the Seo Description field reads
   `fr:SEO description textarea from the named Meta tab (en).`
4. Do not save. Reload the page and agree to leave it without saving.

## Expect

- The Seo Description field is empty.
- The control above it reads `EN → FR`, without "Undo" or "Again".
