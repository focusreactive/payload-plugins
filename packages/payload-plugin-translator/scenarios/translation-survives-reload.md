# See a translation still there after leaving the page

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario A12", in English: in the panel "Open translations", Français reads
  `Not translated`, and the Versions tab reads `Versions 1`.
- In Français, the Title field is empty.

## Steps

1. Open Pages → "Scenario A12" in English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now" and wait until Français reads `Up to date`.
5. Without pressing Save Draft or Publish changes, go to Pages in the side menu. No question about
   unsaved changes appears.
6. Open "Scenario A12" again and switch the locale to Français.

## Expect

- The document title in the header reads `fr:Scenario A12`.
- The Title field reads `fr:Scenario A12`, Seo Title `fr:Scenario A12 SEO`, Meta Description
  `fr:Meta description of scenario A12.`, and the Hero section's Title `fr:Scenario A12 hero`.
- The Save Draft button is disabled: nothing on the screen waits to be saved.
- The Versions tab reads `Versions 2`: the translation was saved as a version of its own.
