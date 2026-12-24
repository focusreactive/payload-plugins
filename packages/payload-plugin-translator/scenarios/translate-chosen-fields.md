# Translate only the fields ticked in a locale

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario A04", in English: the Title field reads `Scenario A04` and the Seo Title field
  `Scenario A04 SEO`.
- In the panel "Open translations", Français reads `Not translated`.

## Steps

1. Open Pages → "Scenario A04" in English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now" and wait until Français reads `Up to date`.
5. Reload the page. Change the English Title to `Scenario A04 renamed` and the Seo Title to
   `Scenario A04 SEO renamed`, and press "Save Draft".
6. Open the panel again. Untick Deutsch and Español. Press the arrow beside Français to show its
   fields, and untick Seo Title, so only Title is ticked.
7. Press "Translate Français". The panel reads `Queued: Français`. Press "Run now" and wait until
   the run ends.
8. Switch the locale to Français and reload the page.

## Expect

- After step 6: Français reads `2 Changed` and `1 of 4 fields`; Title and Seo Title each carry a
  `Changed` tag; the top line reads `1 locale · 1 field` and the button `Translate Français`.
- After step 7: Français reads `1 Changed` and `1 of 4 fields`, and only Seo Title still carries
  `Changed`.
- In Français, the Title field reads `fr:Scenario A04 renamed` and the Seo Title field still reads
  `fr:Scenario A04 SEO`.
- In Français, Meta Description reads `fr:Meta description of scenario A04.`, unchanged.
