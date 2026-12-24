# Translate a flagged locale again and see only the changed field rewritten

## Stand

apps/dev — as set up by the skill (provenance is on).

## Start

- Pages → "Scenario G02": in the panel "Open translations", Deutsch, Français and Español read
  `Not translated`.
- In English, its Seo Title field reads `Scenario G02 SEO`.

## Steps

1. Open Pages → "Scenario G02" with the locale set to English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now".
5. Wait until Français reads `Up to date`, close the panel, switch the locale to Français and
   reload the page.
6. Change the Meta Description field to `Corrigé à la main G02` and press "Publish changes".
7. Switch the locale to English and reload the page. Change the Seo Title field to
   `Scenario G02 SEO changed` and press "Publish changes".
8. Open "Open translations": Français reads `1 Changed`.
9. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
10. The panel reads `Queued: Français`. Press "Run now" and wait until Français reads
    `Up to date`.
11. Close the panel, switch the locale to Français and reload the page.

## Expect

- After step 9, before the run: the top line reads `1 locale · 1 field`.
- After step 10: Français reads `Up to date just now`.
- In Français, the Seo Title field reads `fr:Scenario G02 SEO changed`.
- In Français, the Meta Description field still reads `Corrigé à la main G02`, and the Title field
  still reads `fr:Scenario G02`: the fields whose source did not move were not translated again.
