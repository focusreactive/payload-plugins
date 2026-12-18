# See a translated locale flagged after one English field changes

## Stand

apps/dev — as set up by the skill (provenance is on).

## Start

- Pages → "Scenario G01": in the panel "Open translations", Deutsch, Français and Español read
  `Not translated`.
- In English, its Seo Title field reads `Scenario G01 SEO`.

## Steps

1. Open Pages → "Scenario G01" with the locale set to English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now".
5. Wait until Français reads `Up to date`, close the panel and reload the page.
6. Change the Seo Title field to `Scenario G01 SEO changed` and press "Publish changes".
7. Open "Open translations" again.
8. Press the arrow beside Français to list its fields.
9. Close the panel, switch the locale to Français and reload the page.

## Expect

- After step 7: Français reads `1 Changed` and `1 of 4 fields`, its box partly ticked; Deutsch
  and Español still read `Not translated` and `4 of 4 fields`; the top line reads
  `3 locales · 9 fields`.
- After step 8: under Français only Seo Title is ticked, and it carries the tag `Changed`; Title,
  Meta Description and the hero's Title are unticked.
- In Français, the Seo Title field still reads `fr:Scenario G01 SEO`: flagging translates nothing.
