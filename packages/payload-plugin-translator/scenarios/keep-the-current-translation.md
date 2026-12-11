# Keep a flagged locale's translation without translating it again

## Stand

apps/dev — as set up by the skill (provenance is on).

## Start

- Pages → "Scenario G03": in the panel "Open translations", Deutsch, Français and Español read
  `Not translated`.
- In English, its Seo Title field reads `Scenario G03 SEO`.

## Steps

1. Open Pages → "Scenario G03" with the locale set to English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now".
5. Wait until Français reads `Up to date`, close the panel and reload the page.
6. Change the Seo Title field to `Scenario G03 SEO changed` and press "Publish changes".
7. Open "Open translations" again: Français reads `1 Changed`.
8. Press "…" at the end of Français's row ("More actions for Français") and choose
   "Keep the current translation", the menu's only item.
9. Close the panel, reload the page and open "Open translations" again.
10. Close the panel, switch the locale to Français and reload the page.

## Expect

- After step 8: Français no longer reads `1 Changed`; it reads `Up to date just now` and
  `0 of 4 fields`, unticked, and no run is queued: the top line reads `2 locales · 8 fields`.
- After step 9: Français still reads `Up to date just now`.
- In Français, the Seo Title field still reads `fr:Scenario G03 SEO`: nothing was translated.
